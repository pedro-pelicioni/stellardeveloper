/**
 * Server-side WebAuthn *assertion* verification — the security core of login.
 *
 * The smart-account-kit creates the passkey in the browser and hands us back the
 * raw 65-byte uncompressed secp256r1 (P-256) public key. We store that at
 * registration, then on every login we verify the assertion signature here, in
 * Node, using only `node:crypto` (OpenSSL). No credential id is ever trusted as
 * a bearer token — possession of the private key (proven by a fresh biometric
 * signature over our one-time challenge) is what authenticates the user.
 *
 * References: W3C WebAuthn §7.2 (Verifying an Authentication Assertion).
 */
import { createHash, createPublicKey, verify as cryptoVerify } from 'node:crypto';

function b64urlToBuffer(b64url) {
  return Buffer.from(b64url, 'base64url');
}

/**
 * Convert a raw 65-byte uncompressed P-256 point (0x04 || X || Y) into a
 * KeyObject suitable for ECDSA verification.
 */
function rawP256ToKeyObject(raw) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  if (buf.length !== 65 || buf[0] !== 0x04) {
    throw new Error('Expected a 65-byte uncompressed P-256 public key (0x04 || X || Y)');
  }
  const x = buf.subarray(1, 33);
  const y = buf.subarray(33, 65);
  return createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: x.toString('base64url'),
      y: y.toString('base64url'),
    },
    format: 'jwk',
  });
}

/**
 * @param {object} args
 * @param {Buffer|Uint8Array} args.publicKey  Stored raw 65-byte P-256 key.
 * @param {object} args.assertion             AuthenticationResponseJSON from
 *   @simplewebauthn/browser: { id, rawId, response:{ authenticatorData,
 *   clientDataJSON, signature, userHandle? }, type }.
 * @param {string} args.expectedChallenge     The base64url challenge we issued.
 * @param {string} args.expectedOrigin        e.g. http://localhost:5173
 * @param {string} args.expectedRpId          e.g. localhost
 * @param {number} [args.storedCounter=0]     Last seen signature counter.
 * @returns {{ verified: boolean, newCounter: number, reason?: string }}
 */
export function verifyAssertion({
  publicKey,
  assertion,
  expectedChallenge,
  expectedOrigin,
  expectedRpId,
  storedCounter = 0,
}) {
  try {
    const resp = assertion?.response;
    if (!resp?.authenticatorData || !resp?.clientDataJSON || !resp?.signature) {
      return { verified: false, newCounter: storedCounter, reason: 'malformed assertion' };
    }

    // --- 1. clientDataJSON checks (type, challenge, origin) ---------------
    const clientDataBuf = b64urlToBuffer(resp.clientDataJSON);
    let clientData;
    try {
      clientData = JSON.parse(clientDataBuf.toString('utf8'));
    } catch {
      return { verified: false, newCounter: storedCounter, reason: 'bad clientDataJSON' };
    }
    if (clientData.type !== 'webauthn.get') {
      return { verified: false, newCounter: storedCounter, reason: 'wrong clientData type' };
    }
    if (clientData.challenge !== expectedChallenge) {
      return { verified: false, newCounter: storedCounter, reason: 'challenge mismatch' };
    }
    if (clientData.origin !== expectedOrigin) {
      return { verified: false, newCounter: storedCounter, reason: 'origin mismatch' };
    }

    // --- 2. authenticatorData checks (rpIdHash, flags, counter) -----------
    const authData = b64urlToBuffer(resp.authenticatorData);
    if (authData.length < 37) {
      return { verified: false, newCounter: storedCounter, reason: 'authData too short' };
    }
    const rpIdHash = authData.subarray(0, 32);
    const expectedRpIdHash = createHash('sha256').update(expectedRpId).digest();
    if (!rpIdHash.equals(expectedRpIdHash)) {
      return { verified: false, newCounter: storedCounter, reason: 'rpId mismatch' };
    }

    const flags = authData[32];
    const userPresent = (flags & 0x01) === 0x01;
    const userVerified = (flags & 0x04) === 0x04;
    if (!userPresent) {
      return { verified: false, newCounter: storedCounter, reason: 'user not present' };
    }
    if (!userVerified) {
      // We always request userVerification: 'required', so this must hold.
      return { verified: false, newCounter: storedCounter, reason: 'user not verified (biometric/PIN missing)' };
    }

    const newCounter = authData.readUInt32BE(33);
    // Clone detection: a non-zero counter must strictly increase. Platform
    // authenticators (Apple) keep it at 0 — that's allowed.
    if (newCounter !== 0 && newCounter <= storedCounter) {
      return { verified: false, newCounter, reason: 'counter did not increase (possible cloned authenticator)' };
    }

    // --- 3. ECDSA signature over authData || SHA-256(clientDataJSON) ------
    const clientDataHash = createHash('sha256').update(clientDataBuf).digest();
    const signedData = Buffer.concat([authData, clientDataHash]);
    const signature = b64urlToBuffer(resp.signature); // DER-encoded ECDSA

    const keyObject = rawP256ToKeyObject(publicKey);
    const ok = cryptoVerify(
      'sha256',
      signedData,
      { key: keyObject, dsaEncoding: 'der' },
      signature
    );
    if (!ok) {
      return { verified: false, newCounter, reason: 'signature verification failed' };
    }

    return { verified: true, newCounter };
  } catch (err) {
    return { verified: false, newCounter: storedCounter, reason: err.message };
  }
}
