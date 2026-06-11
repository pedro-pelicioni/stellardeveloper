/**
 * Passkey smart-wallet service.
 *
 * The generic core extracted from Radox: deploy an OpenZeppelin smart-account
 * contract whose sole signer is a WebAuthn passkey, relay fee-sponsored
 * transactions, and read balances. No app-specific assets, roles, or business
 * logic — the only configurable asset is an optional demo token for the wallet
 * view + withdrawals.
 */
import { Client as SmartAccountClient } from 'smart-account-kit-bindings';
import {
  Contract,
  TransactionBuilder,
  BASE_FEE,
  xdr,
  StrKey,
  hash,
  Address,
  Account,
  Asset,
  nativeToScVal,
  scValToNative,
} from '@stellar/stellar-sdk';
import {
  getNetworkPassphrase,
  getOperationsKeypair,
  getSorobanRpcUrl,
  getSorobanServer,
  getNextChannelKeypair,
  isTestnet,
  stellarServer,
  createFreshServer,
} from '../config/stellar.js';
import { StellarService } from './stellar.service.js';
import logger from '../utils/logger.js';

const log = logger.scope('PasskeyWallet');

/** key_data = pubkey(65, uncompressed secp256r1) || credentialId. */
function buildKeyData(publicKey, credentialId) {
  const credentialIdBuffer =
    typeof credentialId === 'string' ? Buffer.from(credentialId, 'base64') : Buffer.from(credentialId);
  return Buffer.concat([Buffer.from(publicKey), credentialIdBuffer]);
}

/** Deterministic contract address from credentialId + deployer (mirrors the kit). */
function deriveContractAddress(credentialId, deployerPublicKey, networkPassphrase) {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(Buffer.from(networkPassphrase)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(deployerPublicKey).toScAddress(),
          salt: hash(credentialId),
        })
      ),
    })
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}

// 5 XLM cap on any fee we sponsor — prevents drain via inflated resource fees.
const MAX_SPONSORED_FEE_STROOPS = 50_000_000;

export class PasskeyWalletService {
  static #rpcServer = null;
  static #channelsClient = null;

  static getRpcServer() {
    if (!this.#rpcServer) this.#rpcServer = getSorobanServer();
    return this.#rpcServer;
  }

  /** OZ Channels client for managed fee sponsorship. Optional. */
  static async getChannelsClient() {
    if (this.#channelsClient) return this.#channelsClient;
    const apiKey = process.env.CHANNELS_API_KEY;
    if (!apiKey) throw new Error('CHANNELS_API_KEY not set');
    const { ChannelsClient } = await import('@openzeppelin/relayer-plugin-channels');
    this.#channelsClient = new ChannelsClient({
      baseUrl: isTestnet()
        ? 'https://channels.openzeppelin.com/testnet'
        : 'https://channels.openzeppelin.com',
      apiKey,
    });
    return this.#channelsClient;
  }

  /** Config the browser SmartAccountKit needs to initialise. */
  static getClientConfig() {
    return {
      rpcUrl: getSorobanRpcUrl(),
      networkPassphrase: getNetworkPassphrase(),
      accountWasmHash: process.env.ACCOUNT_WASM_HASH,
      webauthnVerifierAddress: process.env.WEBAUTHN_VERIFIER_ADDRESS,
      rpId: process.env.WEBAUTHN_RP_ID || 'localhost',
    };
  }

  // -------------------------------------------------------------------------
  // Transaction submission
  // -------------------------------------------------------------------------

  /**
   * Submit a signed transaction. Tries OZ Channels first (if configured), then
   * falls back to a self-sponsored fee-bump paid by OPERATIONS.
   */
  static async sendTransaction(transaction) {
    const xdrStr = typeof transaction === 'string' ? transaction : transaction.toXDR();
    try {
      const channels = await this.getChannelsClient();
      const result = await channels.submitTransaction({ xdr: xdrStr });
      return { success: true, hash: result.hash, status: result.status, sponsored: true };
    } catch (err) {
      log.warn(`Channels unavailable (${err.message}); using self-sponsorship fallback.`);
      return this.submitWithSponsorship(xdrStr);
    }
  }

  /** Soroban func+auth submission — Channels only (no fallback). */
  static async sendSorobanTransaction(funcXdr, authXdrs = []) {
    const channels = await this.getChannelsClient();
    const result = await channels.submitSorobanTransaction({ func: funcXdr, auth: authXdrs });
    return { success: true, hash: result.hash, status: result.status, transactionId: result.transactionId };
  }

  /**
   * Self-sponsorship: wrap the signed inner tx in a fee-bump paid by a channel
   * (or OPERATIONS) account. Retries with escalating fees on tx_insufficient_fee.
   */
  static async submitWithSponsorship(txOrXdr) {
    const networkPassphrase = getNetworkPassphrase();
    const channelKeypair = getNextChannelKeypair();

    const innerTx =
      typeof txOrXdr === 'string'
        ? TransactionBuilder.fromXDR(txOrXdr, networkPassphrase)
        : txOrXdr;

    const innerFee = parseInt(innerTx.fee, 10);
    if (innerFee > MAX_SPONSORED_FEE_STROOPS) {
      throw new Error('Network demand is high right now — please retry in a moment. (fee cap)');
    }

    let server = stellarServer;
    try {
      if (server.serverURL?.toString().includes('/transactions')) server = createFreshServer();
    } catch { /* ignore */ }

    const MAX_RETRIES = 6;
    let lastError;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const feeMultiplier = Math.pow(2, Math.min(attempt + 1, 4));
      const feeBumpFee = Math.max(parseInt(BASE_FEE, 10) * feeMultiplier, innerFee + parseInt(BASE_FEE, 10) * feeMultiplier);
      if (feeBumpFee > MAX_SPONSORED_FEE_STROOPS) break;

      const feeBumpTx = TransactionBuilder.buildFeeBumpTransaction(
        channelKeypair.publicKey(),
        feeBumpFee.toString(),
        innerTx,
        networkPassphrase
      );
      feeBumpTx.sign(channelKeypair);

      if (attempt > 0) {
        const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 16_000);
        await new Promise((r) => setTimeout(r, backoffMs));
      }

      try {
        const result = await server.submitTransaction(feeBumpTx);
        return { success: true, hash: result.hash, ledger: result.ledger, sponsored: true };
      } catch (submitErr) {
        lastError = submitErr;
        const resultCodes =
          submitErr.response?.data?.extras?.result_codes || submitErr.response?.extras?.result_codes;
        if (resultCodes?.transaction === 'tx_insufficient_fee' && attempt < MAX_RETRIES) continue;
        break;
      }
    }

    const extras = lastError?.response?.data?.extras || lastError?.response?.extras;
    const detail = extras?.result_codes ? JSON.stringify(extras.result_codes) : lastError?.message;
    throw new Error(`Fee-sponsored submission failed: ${detail}`);
  }

  // -------------------------------------------------------------------------
  // Deploy (server-side path — optional; the browser kit deploys via /relay)
  // -------------------------------------------------------------------------

  /**
   * Deploy a smart wallet from a passkey credential + public key. The browser
   * kit normally deploys client-side and relays through sendTransaction, so this
   * is mainly here for completeness / server-driven flows.
   */
  static async deploySmartWallet(credentialId, publicKey) {
    const networkPassphrase = getNetworkPassphrase();
    const opsKeypair = getOperationsKeypair();
    const accountWasmHash = process.env.ACCOUNT_WASM_HASH;
    const webauthnVerifierAddress = process.env.WEBAUTHN_VERIFIER_ADDRESS;

    if (!accountWasmHash) throw new Error('ACCOUNT_WASM_HASH is required');
    if (!webauthnVerifierAddress) throw new Error('WEBAUTHN_VERIFIER_ADDRESS is required');

    const credentialIdBuffer = Buffer.from(credentialId, 'base64');
    const publicKeyBuffer = Buffer.isBuffer(publicKey) ? publicKey : Buffer.from(publicKey, 'base64');

    const signer = {
      tag: 'External',
      values: [webauthnVerifierAddress, buildKeyData(publicKeyBuffer, credentialIdBuffer)],
    };

    const deployTx = await SmartAccountClient.deploy(
      { signers: [signer], policies: new Map() },
      {
        networkPassphrase,
        rpcUrl: getSorobanRpcUrl(),
        wasmHash: accountWasmHash,
        publicKey: opsKeypair.publicKey(),
        salt: hash(credentialIdBuffer),
        timeoutInSeconds: 30,
      }
    );
    deployTx.sign(opsKeypair);

    const result = await this.sendTransaction(deployTx.built);
    const contractId = deriveContractAddress(credentialIdBuffer, opsKeypair.publicKey(), networkPassphrase);
    return { success: true, contractId, transactionHash: result.hash };
  }

  /**
   * Verify a smart-wallet contract actually exists on-chain (rejects "ghost"
   * wallets whose deploy silently failed before we persist the user).
   */
  static async contractExists(contractId) {
    try {
      const server = this.getRpcServer();
      const instanceKey = xdr.LedgerKey.contractData(
        new xdr.LedgerKeyContractData({
          contract: Address.fromString(contractId).toScAddress(),
          key: xdr.ScVal.scvLedgerKeyContractInstance(),
          durability: xdr.ContractDataDurability.persistent(),
        })
      );
      const res = await server.getLedgerEntries(instanceKey);
      return Array.isArray(res.entries) && res.entries.length > 0;
    } catch (err) {
      log.debug(`contractExists(${contractId}) check failed: ${err.message}`);
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // Balances + status
  // -------------------------------------------------------------------------

  /** SAC contract id for the native XLM token. */
  static #nativeSacId() {
    return Asset.native().contractId(getNetworkPassphrase());
  }

  /** SAC contract id for the optional demo asset (e.g. testnet USDC), or null. */
  static #demoAssetSacId() {
    const code = process.env.DEMO_ASSET_CODE;
    const issuer = process.env.DEMO_ASSET_ISSUER;
    if (!code || !issuer) return null;
    try {
      return new Asset(code, issuer).contractId(getNetworkPassphrase());
    } catch {
      return null;
    }
  }

  static async #querySacBalance(sacContractId, walletAddress) {
    if (!sacContractId) return '0';
    try {
      const server = this.getRpcServer();
      const contract = new Contract(sacContractId);
      const op = contract.call('balance', nativeToScVal(walletAddress, { type: 'address' }));
      const source = new Account(getOperationsKeypair().publicKey(), '0');
      const sim = await server.simulateTransaction(
        new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: getNetworkPassphrase() })
          .addOperation(op)
          .setTimeout(30)
          .build()
      );
      if (sim.result) {
        const raw = scValToNative(sim.result.retval);
        return (Number(raw) / 10_000_000).toFixed(7);
      }
    } catch (err) {
      log.debug(`SAC balance query failed (${sacContractId}): ${err.message}`);
    }
    return '0';
  }

  static explorerUrl(contractId) {
    const net = isTestnet() ? 'testnet' : 'public';
    const kind = contractId.startsWith('C') ? 'contract' : 'account';
    return `https://stellar.expert/explorer/${net}/${kind}/${contractId}`;
  }

  /** Address + best-effort balances for a deployed smart wallet. */
  static async getWalletStatus(contractId) {
    if (!contractId) return { hasWallet: false };
    const [xlm, demo] = await Promise.all([
      this.#querySacBalance(this.#nativeSacId(), contractId),
      this.#querySacBalance(this.#demoAssetSacId(), contractId),
    ]);
    return {
      hasWallet: true,
      contractId,
      explorer: this.explorerUrl(contractId),
      assetCode: process.env.DEMO_ASSET_CODE || null,
      balances: { xlm, demo },
    };
  }

  // -------------------------------------------------------------------------
  // Withdraw (demo asset transfer out of the smart wallet)
  // -------------------------------------------------------------------------

  /**
   * Build an unsigned SAC transfer (smart wallet -> destination) for the demo
   * asset. The client signs the auth entry with the passkey, then submits.
   */
  static async buildWithdrawalTx(contractId, destination, amount) {
    if (!contractId?.match(/^C[A-Z0-9]{55}$/)) throw new Error('Invalid wallet contract address');
    if (!destination?.match(/^[GC][A-Z0-9]{55}$/)) {
      throw new Error('Destination must be a Stellar address (G...) or contract (C...)');
    }
    const parsed = parseFloat(amount);
    if (!amount || isNaN(parsed) || parsed <= 0) throw new Error('Amount must be a positive number');
    if (parsed > 1_000_000_000) throw new Error('Amount exceeds maximum');

    const sacContractId = this.#demoAssetSacId();
    if (!sacContractId) throw new Error('No demo asset configured (set DEMO_ASSET_CODE/DEMO_ASSET_ISSUER)');

    const networkPassphrase = getNetworkPassphrase();
    const opsKeypair = getOperationsKeypair();
    const server = this.getRpcServer();
    const amountBigInt = BigInt(Math.floor(parsed * 10_000_000));

    const contract = new Contract(sacContractId);
    const transferOp = contract.call(
      'transfer',
      xdr.ScVal.scvAddress(Address.fromString(contractId).toScAddress()),
      xdr.ScVal.scvAddress(Address.fromString(destination).toScAddress()),
      nativeToScVal(amountBigInt, { type: 'i128' })
    );

    let tx = new TransactionBuilder(await server.getAccount(opsKeypair.publicKey()), {
      fee: BASE_FEE,
      networkPassphrase,
    })
      .addOperation(transferOp)
      .setTimeout(180)
      .build();

    tx = await StellarService.prepareSorobanTransaction(tx);
    tx.sign(opsKeypair); // ops is the source/fee account; passkey signs the SAC auth entry

    return { xdr: tx.toXDR(), networkPassphrase, sacContractId };
  }

  /** Validate + submit a passkey-signed withdrawal. */
  static async submitWithdrawalTx(signedXdr) {
    const tx = TransactionBuilder.fromXDR(signedXdr, getNetworkPassphrase());
    if (!tx.operations || tx.operations.length !== 1) {
      throw new Error('Invalid withdrawal: expected exactly one operation');
    }
    if (tx.operations[0].type !== 'invokeHostFunction') {
      throw new Error(`Invalid withdrawal: unexpected operation '${tx.operations[0].type}'`);
    }
    const result = await this.sendTransaction(tx);
    if (!result?.hash) throw new Error('Withdrawal submission returned no hash');
    return { hash: result.hash, status: result.status };
  }
}
