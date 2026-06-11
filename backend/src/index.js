import 'dotenv/config';
import app from './app.js';
import logger from './utils/logger.js';

const log = logger.scope('Server');
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  log.info(`Passkey Wallet SDK backend listening on http://localhost:${PORT}`);
  log.info(`Network: ${process.env.STELLAR_NETWORK || 'testnet'} · RP ID: ${process.env.WEBAUTHN_RP_ID || 'localhost'}`);
  if (!process.env.RESEND_API_KEY) log.info('Email: console mode (codes print to this log).');
});
