/**
 * Session layer: stateless JWT access tokens + opaque, rotating refresh tokens.
 *
 * - Access token: short-lived JWT (HS256), sent as `Authorization: Bearer`.
 *   Checked against a logout blocklist that FAILS CLOSED.
 * - Refresh token: random 64 bytes, stored hashed in the DB, 7-day life,
 *   single-use with rotation + replay detection (a reused token revokes the
 *   whole chain). Delivered as an httpOnly cookie scoped to /api/auth.
 */
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../config/prisma.js';
import { isTokenBlocklisted } from '../config/store.js';
import logger from '../utils/logger.js';

const log = logger.scope('Auth');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('FATAL: JWT_SECRET is required. Run `npm run setup` or set it in backend/.env.');
}

const ACCESS_TOKEN_TTL = '24h';
const REFRESH_TOKEN_EXPIRY_DAYS = 7;
const REFRESH_COOKIE = 'rt';

export const generateToken = (payload, expiresIn = ACCESS_TOKEN_TTL) =>
  jwt.sign(payload, JWT_SECRET, { expiresIn });

/** Verify any token signed with our secret. Throws on invalid/expired. */
export const verifyToken = (token) => jwt.verify(token, JWT_SECRET);

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Required-auth middleware. Adds req.user = { userId, email }. */
export const authenticateToken = async (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, error: 'Access token required' });

  let blocked;
  try {
    blocked = isTokenBlocklisted(token);
  } catch (err) {
    log.error('Blocklist check failed — failing closed:', err.message);
    return res.status(503).json({ success: false, error: 'Auth service temporarily unavailable' });
  }
  if (blocked) {
    return res.status(401).json({ success: false, error: 'Token invalidated. Please log in again.' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(403).json({ success: false, error: 'Invalid or expired token' });
  }
};

export async function generateRefreshToken(userId) {
  const rawToken = crypto.randomBytes(64).toString('base64url');
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 86_400_000);
  await prisma.refreshToken.create({ data: { tokenHash: hashToken(rawToken), userId, expiresAt } });
  return rawToken;
}

/** Validate + rotate. Returns a new access+refresh pair, or null if invalid. */
export async function rotateRefreshToken(rawToken) {
  const tokenHash = hashToken(rawToken);
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    // Reuse of an already-rotated token => likely theft. Revoke the live chain.
    if (existing?.revokedAt && existing.replacedBy) {
      await prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return null;
  }

  const newRawToken = crypto.randomBytes(64).toString('base64url');
  const newHash = hashToken(newRawToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 86_400_000);

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), replacedBy: newHash },
    }),
    prisma.refreshToken.create({ data: { tokenHash: newHash, userId: existing.userId, expiresAt } }),
  ]);

  const user = await prisma.user.findUnique({
    where: { id: existing.userId },
    select: { id: true, email: true },
  });
  if (!user) return null;

  const accessToken = generateToken({ userId: user.id, email: user.email });
  return { accessToken, refreshToken: newRawToken, userId: user.id };
}

export function setRefreshCookie(res, rawToken) {
  const frontendUrl = process.env.FRONTEND_URL || '';
  const requiresSecure = process.env.NODE_ENV === 'production' || frontendUrl.startsWith('https://');
  res.cookie(REFRESH_COOKIE, rawToken, {
    httpOnly: true,
    secure: requiresSecure,
    sameSite: 'lax',
    maxAge: REFRESH_TOKEN_EXPIRY_DAYS * 86_400_000,
    path: '/api/auth',
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
}

export function getRefreshTokenFromCookies(cookies) {
  return cookies?.[REFRESH_COOKIE] || null;
}
