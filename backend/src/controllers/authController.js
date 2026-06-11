/**
 * Auth controller: SmartAccountKit config, email-code verification, registration
 * (persist the passkey-controlled wallet), and secure passkey login.
 */
import crypto from 'crypto';
import { PasskeyWalletService } from '../services/passkeyWallet.service.js';
import { EmailService, generate6DigitCode } from '../services/email.service.js';
import { UserModel } from '../models/user.js';
import { verifyAssertion } from '../utils/webauthnAssertion.js';
import {
  storeEmailCode,
  verifyEmailCode,
  storeChallenge,
  consumeChallenge,
  blocklistToken,
} from '../config/store.js';
import {
  generateToken,
  verifyToken,
  generateRefreshToken,
  rotateRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  getRefreshTokenFromCookies,
} from '../middleware/auth.js';
import logger from '../utils/logger.js';

const log = logger.scope('AuthController');

const RP_ID = process.env.WEBAUTHN_RP_ID || 'localhost';
const ORIGIN = process.env.WEBAUTHN_ORIGIN || 'http://localhost:5173';

function publicUser(user) {
  return { id: user.id, email: user.email, stellarContractId: user.stellarContractId };
}

export const AuthController = {
  /** GET /api/auth/config — browser SmartAccountKit init config. */
  getConfig(_req, res) {
    res.json(PasskeyWalletService.getClientConfig());
  },

  /** POST /api/auth/email/start — send a 6-digit code to the email. */
  async startEmailVerification(req, res, next) {
    try {
      const email = String(req.body.email).toLowerCase().trim();
      const code = generate6DigitCode();
      storeEmailCode(email, code);
      await EmailService.send6DigitVerificationCode(email, code);
      res.json({ success: true, message: 'Verification code sent.' });
    } catch (err) {
      next(err);
    }
  },

  /** POST /api/auth/email/verify — exchange a correct code for a registrationToken. */
  async verifyEmail(req, res, next) {
    try {
      const email = String(req.body.email).toLowerCase().trim();
      const code = String(req.body.code).trim();
      const result = verifyEmailCode(email, code);

      if (result !== 'ok') {
        const map = {
          invalid: 'Incorrect code.',
          expired: 'Code expired — request a new one.',
          too_many_attempts: 'Too many attempts — request a new code.',
        };
        return res.status(400).json({ success: false, error: map[result] || 'Verification failed.' });
      }

      const registrationToken = generateToken({ purpose: 'register', email }, '15m');
      res.json({ success: true, registrationToken });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/auth/register — finalise sign-up.
   * Body: { email, contractId, credentialId, publicKey(base64), passkeyEcosystem, registrationToken }
   * The passkey + wallet were created client-side by the SmartAccountKit.
   */
  async register(req, res, next) {
    try {
      const { contractId, credentialId, publicKey, passkeyEcosystem, registrationToken } = req.body;
      const email = String(req.body.email).toLowerCase().trim();

      // 1. Prove the email was verified in this session.
      let claims;
      try {
        claims = verifyToken(registrationToken);
      } catch {
        return res.status(401).json({ success: false, error: 'Email verification expired. Start over.' });
      }
      if (claims.purpose !== 'register' || claims.email !== email) {
        return res.status(401).json({ success: false, error: 'Email verification mismatch.' });
      }

      // 2. No duplicate account / credential.
      if (await UserModel.findByEmail(email)) {
        return res.status(409).json({ success: false, error: 'An account with this email already exists.' });
      }
      if (await UserModel.findByCredentialId(credentialId)) {
        return res.status(409).json({ success: false, error: 'This passkey is already registered.' });
      }

      // 3. Reject ghost wallets — the contract must really exist on-chain.
      if (!(await PasskeyWalletService.contractExists(contractId))) {
        return res.status(400).json({
          success: false,
          error: 'Smart wallet was not found on-chain. The deploy may have failed — please try again.',
        });
      }

      // 4. Persist. publicKey (raw 65-byte secp256r1) is what we verify logins against.
      const user = await UserModel.create({
        email,
        stellarContractId: contractId,
        passkeyCredentialId: credentialId,
        passkeyPublicKey: Buffer.from(publicKey, 'base64'),
        passkeyEcosystem,
      });

      // 5. Issue session.
      const token = generateToken({ userId: user.id, email: user.email });
      const refreshToken = await generateRefreshToken(user.id);
      setRefreshCookie(res, refreshToken);

      EmailService.sendWelcomeEmail(email).catch(() => {}); // fire-and-forget

      res.json({ success: true, data: { token, user: publicUser(user) } });
    } catch (err) {
      next(err);
    }
  },

  /** GET /api/auth/passkey-login/discover — issue a one-time login challenge. */
  getLoginChallenge(_req, res) {
    const challenge = crypto.randomBytes(32).toString('base64url');
    storeChallenge(challenge);
    res.json({ success: true, challenge, rpId: RP_ID, timeout: 60_000, userVerification: 'required' });
  },

  /**
   * POST /api/auth/passkey-login/discover — verify the assertion, issue a session.
   * Body: { assertion } (AuthenticationResponseJSON from @simplewebauthn/browser)
   */
  async passkeyLogin(req, res, next) {
    try {
      const assertion = req.body.assertion;
      const credentialId = assertion?.id;
      if (!credentialId || !assertion?.response?.clientDataJSON) {
        return res.status(400).json({ success: false, error: 'Malformed passkey assertion.' });
      }

      // Resolve the account by credential id (public, not a secret).
      const user = await UserModel.findByCredentialId(credentialId);
      if (!user || !user.passkeyPublicKey) {
        return res.status(401).json({ success: false, error: 'No account found for this passkey.' });
      }

      // The challenge must be one WE issued and not yet used.
      let challenge;
      try {
        const clientData = JSON.parse(Buffer.from(assertion.response.clientDataJSON, 'base64url').toString('utf8'));
        challenge = clientData.challenge;
      } catch {
        return res.status(400).json({ success: false, error: 'Bad clientDataJSON.' });
      }
      if (!consumeChallenge(challenge)) {
        return res.status(401).json({ success: false, error: 'Challenge expired or already used. Try again.' });
      }

      // Verify the signature server-side. THIS is the authentication.
      const { verified, newCounter, reason } = verifyAssertion({
        publicKey: user.passkeyPublicKey,
        assertion,
        expectedChallenge: challenge,
        expectedOrigin: ORIGIN,
        expectedRpId: RP_ID,
        storedCounter: user.passkeyCounter,
      });
      if (!verified) {
        log.warn(`Passkey login rejected for user ${user.id}: ${reason}`);
        return res.status(401).json({ success: false, error: 'Passkey verification failed.' });
      }

      await UserModel.touchLogin(user.id, newCounter);

      const token = generateToken({ userId: user.id, email: user.email });
      const refreshToken = await generateRefreshToken(user.id);
      setRefreshCookie(res, refreshToken);

      res.json({ success: true, data: { token, user: publicUser(user) } });
    } catch (err) {
      next(err);
    }
  },

  /** POST /api/auth/refresh — rotate the refresh cookie into a fresh access token. */
  async refresh(req, res, next) {
    try {
      const raw = getRefreshTokenFromCookies(req.cookies);
      if (!raw) return res.status(401).json({ success: false, error: 'No refresh token.' });

      const result = await rotateRefreshToken(raw);
      if (!result) {
        clearRefreshCookie(res);
        return res.status(401).json({ success: false, error: 'Invalid or expired session. Log in again.' });
      }
      setRefreshCookie(res, result.refreshToken);
      res.json({ success: true, data: { token: result.accessToken } });
    } catch (err) {
      next(err);
    }
  },

  /** POST /api/auth/logout — blocklist the access token + clear the cookie. */
  async logout(req, res, next) {
    try {
      const token = req.headers['authorization']?.split(' ')[1];
      if (token) {
        const ttl = (req.user?.exp || 0) - Math.floor(Date.now() / 1000);
        if (ttl > 0) blocklistToken(token, ttl);
      }
      clearRefreshCookie(res);
      res.json({ success: true, message: 'Logged out.' });
    } catch (err) {
      next(err);
    }
  },
};
