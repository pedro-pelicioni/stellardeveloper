import express from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validator.js';
import { authenticateToken } from '../middleware/auth.js';
import { AuthController } from '../controllers/authController.js';

const router = express.Router();

router.get('/config', AuthController.getConfig);

router.post(
  '/email/start',
  [body('email').isEmail().withMessage('A valid email is required'), validate],
  AuthController.startEmailVerification
);

router.post(
  '/email/verify',
  [
    body('email').isEmail().withMessage('A valid email is required'),
    body('code').isLength({ min: 6, max: 6 }).withMessage('Enter the 6-digit code'),
    validate,
  ],
  AuthController.verifyEmail
);

router.post(
  '/register',
  [
    body('email').isEmail(),
    body('contractId').matches(/^C[A-Z0-9]{55}$/).withMessage('Invalid contract id'),
    body('credentialId').notEmpty(),
    body('publicKey').notEmpty(),
    body('registrationToken').notEmpty(),
    validate,
  ],
  AuthController.register
);

router.get('/passkey-login/discover', AuthController.getLoginChallenge);
router.post(
  '/passkey-login/discover',
  [body('assertion').notEmpty().withMessage('Assertion required'), validate],
  AuthController.passkeyLogin
);

router.post('/refresh', AuthController.refresh);
router.post('/logout', authenticateToken, AuthController.logout);

export default router;
