import express from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validator.js';
import { authenticateToken } from '../middleware/auth.js';
import { strictLimiter } from '../middleware/rateLimit.js';
import { WalletController } from '../controllers/walletController.js';

const router = express.Router();

// PUBLIC fee-sponsorship relay (the browser kit posts here during deploy).
router.post('/relay', strictLimiter, WalletController.relay);
router.post('/submit-tx', strictLimiter, WalletController.relay);

// Authenticated wallet operations.
router.get('/status', authenticateToken, WalletController.status);
router.post(
  '/withdraw/propose',
  authenticateToken,
  [body('destination').notEmpty(), body('amount').notEmpty(), validate],
  WalletController.withdrawPropose
);
router.post(
  '/withdraw/submit',
  authenticateToken,
  [body('xdr').notEmpty(), validate],
  WalletController.withdrawSubmit
);

export default router;
