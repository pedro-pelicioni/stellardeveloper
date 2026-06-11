/**
 * Stellar / Soroban network + key configuration.
 *
 * Everything here is generic Stellar plumbing — no app-specific assets or roles.
 * The only keypair the SDK needs is OPERATIONS: it is the deployer/source and the
 * fee sponsor for the self-sponsorship fee-bump fallback.
 */
import { Keypair, Networks, rpc, Horizon, BASE_FEE } from '@stellar/stellar-sdk';
import logger from '../utils/logger.js';

const log = logger.scope('Stellar');

export function isTestnet() {
  const net = (process.env.STELLAR_NETWORK || 'testnet').toLowerCase();
  return net !== 'public' && net !== 'mainnet' && net !== 'pubnet';
}

export function getNetworkPassphrase() {
  return isTestnet() ? Networks.TESTNET : Networks.PUBLIC;
}

export function getSorobanRpcUrl() {
  if (process.env.SOROBAN_RPC_URL) return process.env.SOROBAN_RPC_URL;
  if (isTestnet()) return 'https://soroban-testnet.stellar.org';
  throw new Error('SOROBAN_RPC_URL is required on mainnet (no default).');
}

export function getHorizonUrl() {
  if (process.env.STELLAR_HORIZON_URL) return process.env.STELLAR_HORIZON_URL;
  return isTestnet()
    ? 'https://horizon-testnet.stellar.org'
    : 'https://horizon.stellar.org';
}

/**
 * Build a Soroban RPC server, applying optional auth headers and (for local
 * RPCs) http allowance.
 */
export function getSorobanServer() {
  const url = getSorobanRpcUrl();
  const opts = { allowHttp: url.startsWith('http://') };
  const headers = {};
  if (process.env.SOROBAN_RPC_API_KEY) headers['X-API-Key'] = process.env.SOROBAN_RPC_API_KEY;
  if (process.env.SOROBAN_RPC_HEADER) {
    const idx = process.env.SOROBAN_RPC_HEADER.indexOf(':');
    if (idx > 0) {
      headers[process.env.SOROBAN_RPC_HEADER.slice(0, idx).trim()] =
        process.env.SOROBAN_RPC_HEADER.slice(idx + 1).trim();
    }
  }
  if (Object.keys(headers).length) opts.headers = headers;
  return new rpc.Server(url, opts);
}

/**
 * Horizon server, sanitizing a stray `/transactions` suffix that some proxies
 * append (which would break submitTransaction's path building).
 */
export function createFreshServer() {
  const clean = getHorizonUrl().replace(/\/transactions\/?$/, '');
  return new Horizon.Server(clean, { allowHttp: clean.startsWith('http://') });
}

/** Shared Horizon instance (used by the fee-bump submit path). */
export const stellarServer = createFreshServer();

let _operationsKeypair = null;

/**
 * The deployer / fee-sponsor keypair. FATAL if unset — without it the backend
 * cannot sponsor deploys. `npm run setup` generates and funds it.
 */
export function getOperationsKeypair() {
  if (_operationsKeypair) return _operationsKeypair;
  const secret = process.env.OPERATIONS_SECRET_KEY;
  if (!secret) {
    throw new Error(
      'OPERATIONS_SECRET_KEY is required. Run `npm run setup` to generate and fund one.'
    );
  }
  _operationsKeypair = Keypair.fromSecret(secret);
  return _operationsKeypair;
}

/**
 * Round-robin channel-account pool for the fee-bump fallback (prevents
 * tx_bad_seq under concurrency). Falls back to OPERATIONS when no CHANNEL_*
 * keys are configured.
 */
const _channelKeypairs = (() => {
  const keys = [];
  for (let i = 1; i <= 10; i++) {
    const secret = process.env[`CHANNEL_${i}_SECRET_KEY`];
    if (secret) {
      try {
        keys.push(Keypair.fromSecret(secret));
      } catch {
        log.warn(`CHANNEL_${i}_SECRET_KEY is not a valid secret — ignoring.`);
      }
    }
  }
  return keys;
})();

let _channelCursor = 0;

export function getNextChannelKeypair() {
  if (_channelKeypairs.length === 0) return getOperationsKeypair();
  const kp = _channelKeypairs[_channelCursor % _channelKeypairs.length];
  _channelCursor += 1;
  return kp;
}

export { BASE_FEE };
