/**
 * Minimal Soroban transaction helpers used by the wallet flow.
 * (The full Radox stellar.service had ~2000 lines of token-issuance logic; this
 * keeps only the two pieces the passkey wallet actually needs.)
 */
import { rpc } from '@stellar/stellar-sdk';
import { getSorobanServer, createFreshServer } from '../config/stellar.js';
import logger from '../utils/logger.js';

const log = logger.scope('StellarService');

export class StellarService {
  /** Simulate a Soroban transaction, throwing a readable error on failure. */
  static async simulateSorobanTransaction(transaction) {
    const server = getSorobanServer();
    const sim = await server.simulateTransaction(transaction);
    if (rpc.Api.isSimulationError(sim)) {
      throw new Error(`Soroban simulation failed: ${sim.error}`);
    }
    return sim;
  }

  /**
   * Simulate + assemble a Soroban transaction and widen the timebounds so the
   * user has time to sign with their passkey before submission.
   */
  static async prepareSorobanTransaction(transaction) {
    const server = getSorobanServer();
    const sim = await this.simulateSorobanTransaction(transaction);
    const prepared = rpc.assembleTransaction(transaction, sim).build();

    // Give the user 5 minutes to complete the passkey signing flow.
    const nowSec = Math.floor(Date.now() / 1000);
    prepared.timeBounds = { minTime: '0', maxTime: String(nowSec + 300) };
    return prepared;
  }

  /** Classic Horizon account info (balances/flags) for G-address wallets. */
  static async getAccountInfo(publicKey) {
    const horizon = createFreshServer();
    try {
      const account = await horizon.loadAccount(publicKey);
      return {
        publicKey,
        balances: account.balances,
        sequenceNumber: account.sequenceNumber(),
      };
    } catch (err) {
      log.debug(`getAccountInfo(${publicKey}) failed: ${err.message}`);
      throw err;
    }
  }
}
