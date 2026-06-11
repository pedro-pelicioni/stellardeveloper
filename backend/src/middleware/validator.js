import { validationResult } from 'express-validator';

/** Turns express-validator failures into a 400 with the first message. */
export function validate(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  return res.status(400).json({ success: false, error: errors.array()[0].msg, errors: errors.array() });
}
