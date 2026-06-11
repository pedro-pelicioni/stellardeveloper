import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { authLimiter, apiLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/authRoutes.js';
import walletRoutes from './routes/walletRoutes.js';
import logger from './utils/logger.js';

const log = logger.scope('App');
const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(cookieParser());
// Passkey/Soroban XDRs can be a few hundred KB — give headroom.
app.use(express.json({ limit: '2mb' }));
if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'passkey-wallet-sdk' }));

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/wallets', apiLimiter, walletRoutes);

// 404
app.use((req, res) => res.status(404).json({ success: false, error: `Not found: ${req.method} ${req.path}` }));

// Central error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  log.error(`${req.method} ${req.path} —`, err.message);
  if (process.env.NODE_ENV !== 'production') log.debug(err.stack);
  res.status(err.status || 500).json({ success: false, error: err.message || 'Internal server error' });
});

export default app;
