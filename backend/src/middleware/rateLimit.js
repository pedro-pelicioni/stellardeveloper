import rateLimit from 'express-rate-limit';

const json = (res, msg) => res.status(429).json({ success: false, error: msg });

/** Auth endpoints (login/register/email): tight. */
export const authLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => json(res, 'Too many attempts. Please wait a minute and try again.'),
});

/** Relay / submit endpoints: very tight (they cost real fees). */
export const strictLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => json(res, 'Too many transactions. Please slow down.'),
});

/** General API. */
export const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => json(res, 'Too many requests.'),
});
