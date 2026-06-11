/**
 * In-memory TTL store — the zero-infra stand-in for Redis.
 *
 * Holds three short-lived things that must NOT live in the SQL database:
 *   1. 6-digit email verification codes (10 min TTL, max 5 attempts)
 *   2. WebAuthn login challenges (5 min TTL, one-time use)
 *   3. A blocklist of JWTs invalidated by logout (TTL = token's remaining life)
 *
 * The interface mirrors what a Redis-backed implementation would expose, so
 * swapping in `ioredis` for production is a drop-in replacement (see README).
 *
 * NOTE: process-local. Fine for a single-node dev/demo. For multiple backend
 * instances, back this with Redis so all nodes share the same state.
 */
import logger from '../utils/logger.js';

const log = logger.scope('Store');

/** key -> { value, expiresAt } */
const kv = new Map();

function now() {
  return Date.now();
}

function setWithTtl(key, value, ttlSeconds) {
  kv.set(key, { value, expiresAt: now() + ttlSeconds * 1000 });
}

function getLive(key) {
  const entry = kv.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= now()) {
    kv.delete(key);
    return undefined;
  }
  return entry.value;
}

// Sweep expired entries every minute so the Map doesn't grow unbounded.
const sweep = setInterval(() => {
  const t = now();
  for (const [key, entry] of kv) {
    if (entry.expiresAt <= t) kv.delete(key);
  }
}, 60_000);
// Don't keep the event loop alive just for the sweeper.
if (typeof sweep.unref === 'function') sweep.unref();

// ---------------------------------------------------------------------------
// 6-digit email verification codes
// ---------------------------------------------------------------------------
const EMAIL_CODE_TTL_SECONDS = 10 * 60;
const MAX_CODE_ATTEMPTS = 5;

function emailKey(email) {
  return `email_verify:${email.toLowerCase()}`;
}

export function storeEmailCode(email, code) {
  setWithTtl(emailKey(email), { code, attempts: 0 }, EMAIL_CODE_TTL_SECONDS);
}

/**
 * @returns {'ok' | 'invalid' | 'expired' | 'too_many_attempts'}
 */
export function verifyEmailCode(email, code) {
  const key = emailKey(email);
  const entry = getLive(key);
  if (!entry) return 'expired';

  if (entry.attempts >= MAX_CODE_ATTEMPTS) {
    kv.delete(key);
    return 'too_many_attempts';
  }

  if (entry.code !== String(code).trim()) {
    entry.attempts += 1;
    return 'invalid';
  }

  kv.delete(key); // single-use
  return 'ok';
}

// ---------------------------------------------------------------------------
// WebAuthn login challenges (one-time, server-issued)
// ---------------------------------------------------------------------------
const CHALLENGE_TTL_SECONDS = 5 * 60;

export function storeChallenge(challenge) {
  setWithTtl(`webauthn_challenge:${challenge}`, true, CHALLENGE_TTL_SECONDS);
}

/** Consume a challenge: true exactly once, then it's gone (replay-proof). */
export function consumeChallenge(challenge) {
  const key = `webauthn_challenge:${challenge}`;
  const present = getLive(key) === true;
  if (present) kv.delete(key);
  return present;
}

// ---------------------------------------------------------------------------
// JWT blocklist (logout). Stored until the token would have expired anyway.
// ---------------------------------------------------------------------------
export function blocklistToken(token, ttlSeconds) {
  try {
    setWithTtl(`jwt_blocklist:${token}`, true, Math.max(1, ttlSeconds));
    return true;
  } catch (err) {
    log.error('blocklistToken failed:', err.message);
    return false;
  }
}

export function isTokenBlocklisted(token) {
  return getLive(`jwt_blocklist:${token}`) === true;
}
