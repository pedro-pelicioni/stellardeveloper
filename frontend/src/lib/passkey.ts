import { SmartAccountKit } from 'smart-account-kit';

const API_URL = import.meta.env.VITE_API_URL || '/api';
const APP_NAME = 'Passkey SDK';

/** sessionStorage = tab-scoped; survives reloads, not closed tabs. */
const CRED_STORAGE_KEY = 'passkey_sdk_credential';

export interface SdkUser {
  id: number;
  email: string;
  stellarContractId?: string;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  error?: string;
  data: { token: string; user: SdkUser };
}

export interface RegisterResult {
  credentialId: string;
  contractId: string;
  /** base64 of the raw 65-byte uncompressed secp256r1 public key. */
  publicKey: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * Thin wrapper around the OpenZeppelin smart-account-kit that:
 *  - fetches network config from the backend (/auth/config),
 *  - forces platform authenticator + userVerification:'required' (Face/Touch ID),
 *  - deploys a passkey-controlled smart wallet on registration,
 *  - performs usernameless login, and
 *  - signs Soroban transactions with the passkey.
 */
export class PasskeyClient {
  private kit: SmartAccountKit | null = null;
  private baseUrl: string;
  /** Dedupes concurrent init() calls — preserves Chrome's transient-activation window. */
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.baseUrl = API_URL;
  }

  private get lastCredentialId(): string | null {
    try {
      return sessionStorage.getItem(CRED_STORAGE_KEY);
    } catch {
      return null;
    }
  }
  private set lastCredentialId(value: string | null) {
    try {
      if (value) sessionStorage.setItem(CRED_STORAGE_KEY, value);
      else sessionStorage.removeItem(CRED_STORAGE_KEY);
    } catch {
      /* private browsing */
    }
  }

  /** Reset cached state — call on logout. */
  reset(): void {
    this.lastCredentialId = null;
    this.kit = null;
    this.initPromise = null;
  }

  /** Initialise the kit from backend config. Safe to call repeatedly (deduped). */
  async init(): Promise<void> {
    if (this.kit) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this._doInit();
    return this.initPromise;
  }

  private async _doInit(): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/auth/config`);
      if (!response.ok) throw new Error('Failed to fetch auth config');
      const config = await response.json();

      const { startRegistration, startAuthentication } = await import('@simplewebauthn/browser');

      // Force platform authenticator at registration so iOS/Android show Face/Touch
      // ID instead of the cross-device QR / security-key modal.
      const wrappedStartRegistration: typeof startRegistration = (opts) => {
        if (opts.optionsJSON) {
          opts.optionsJSON.authenticatorSelection = {
            ...opts.optionsJSON.authenticatorSelection,
            authenticatorAttachment: 'platform',
            residentKey: 'required',
            userVerification: 'required',
          };
        }
        return startRegistration(opts);
      };

      // Force userVerification:'required' at auth. The kit hardcodes 'preferred',
      // which lets Safari skip biometric (UV bit = 0) and the on-chain verifier
      // then rejects the signature.
      const wrappedStartAuthentication: typeof startAuthentication = (opts) => {
        if (opts.optionsJSON) opts.optionsJSON.userVerification = 'required';
        return startAuthentication(opts);
      };

      this.kit = new SmartAccountKit({
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        accountWasmHash: config.accountWasmHash,
        webauthnVerifierAddress: config.webauthnVerifierAddress,
        rpId: config.rpId,
        // Backend acts as the fee-sponsorship relay proxy.
        relayerUrl: `${this.baseUrl}/wallets/relay`,
        timeoutInSeconds: 300,
        webAuthn: {
          startRegistration: wrappedStartRegistration,
          startAuthentication: wrappedStartAuthentication,
        },
      });
    } catch (error) {
      this.initPromise = null; // allow retry
      throw error;
    }
  }

  /**
   * Create a passkey + deploy its smart wallet in a single ceremony.
   * Returns the data the backend needs to persist the account.
   */
  async register(username: string): Promise<RegisterResult> {
    await this.init();
    if (!this.kit) throw new Error('SmartAccountKit not initialized');

    const result = await this.kit.createWallet(APP_NAME, username, {
      autoSubmit: true, // kit submits the deploy via the relayer
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'required',
        userVerification: 'required',
      },
    });

    if (!result?.credentialId || !result?.contractId || !result?.publicKey) {
      throw new Error('Wallet creation returned incomplete data');
    }
    // The SDK returns { success: false } silently on a failed submit.
    if (result.submitResult && !result.submitResult.success) {
      throw new Error(
        `Wallet deployment failed: ${result.submitResult.error || 'not confirmed on-chain'}. Please try again.`
      );
    }

    this.lastCredentialId = result.credentialId;
    return {
      credentialId: result.credentialId,
      contractId: result.contractId,
      publicKey: bytesToBase64(result.publicKey),
    };
  }

  /**
   * Usernameless login. Performs the WebAuthn assertion and returns the full
   * AuthenticationResponseJSON, which the backend verifies server-side.
   */
  async discoverLogin(): Promise<AuthResponse> {
    try {
      const challengeResponse = await fetch(`${this.baseUrl}/auth/passkey-login/discover`);
      if (!challengeResponse.ok) throw new Error('Failed to get login challenge');
      const { challenge, rpId } = await challengeResponse.json();

      const { startAuthentication } = await import('@simplewebauthn/browser');
      const assertion = await startAuthentication({
        optionsJSON: {
          challenge, // base64url, server-issued
          rpId,
          allowCredentials: [], // empty = show all discoverable passkeys for this RP
          userVerification: 'required',
          timeout: 60000,
        },
      });

      // Cache for silent signing later (avoids a second prompt).
      this.lastCredentialId = assertion.id;

      const authResponse = await fetch(`${this.baseUrl}/auth/passkey-login/discover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ assertion }),
      });
      const data = await authResponse.json();
      if (!authResponse.ok || !data.success) throw new Error(data.error || 'Authentication failed');
      return data;
    } catch (error: unknown) {
      if (error instanceof Error && error.name === 'NotAllowedError') {
        throw new Error('Passkey authentication was cancelled or timed out');
      }
      throw error;
    }
  }

  /**
   * Sign a Soroban transaction XDR with the passkey. Signs only the auth entries
   * belonging to the user's smart wallet, then rebuilds the tx (preserving
   * sorobanData, which cloneFrom otherwise drops -> tx_malformed).
   */
  async signTransaction(xdr: string, _walletContractId?: string): Promise<string> {
    await this.init();
    if (!this.kit) throw new Error('SmartAccountKit not initialized');

    if (!this.kit.credentialId) {
      if (this.lastCredentialId) {
        await this.kit.connectWallet({ credentialId: this.lastCredentialId });
      } else {
        await this.kit.connectWallet({ prompt: true });
      }
    }

    const { TransactionBuilder, Operation, StrKey } = await import('@stellar/stellar-sdk');
    const tx = TransactionBuilder.fromXDR(xdr, this.kit.networkPassphrase);

    // The Soroban auth entries live on the invokeHostFunction op. These XDR
    // accessor chains aren't usefully typed by the SDK, so we use `any` here.
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const op = tx.operations[0] as any;
    if (!op?.auth?.length) return tx.toXDR();

    const contractId = this.kit.contractId!;
    const signedAuth: any[] = [];

    for (const entry of op.auth) {
      const creds = entry.credentials();
      if (creds.switch().name === 'sorobanCredentialsAddress') {
        const addr = creds.address().address();
        if (addr.switch().name === 'scAddressTypeContract') {
          const entryContractId = StrKey.encodeContract(addr.contractId());
          if (entryContractId === contractId) {
            signedAuth.push(await this.kit.signAuthEntry(entry));
            continue;
          }
        }
      }
      signedAuth.push(entry);
    }

    let sorobanData: any;
    try {
      sorobanData = (tx as any).toEnvelope().v1().tx().ext().sorobanData();
    } catch {
      /* non-Soroban tx — proceed without */
    }

    const newTx = TransactionBuilder.cloneFrom(tx as any, { fee: tx.fee, sorobanData })
      .clearOperations()
      .addOperation(Operation.invokeHostFunction({ func: op.func, auth: signedAuth }))
      .build();
    /* eslint-enable @typescript-eslint/no-explicit-any */

    return newTx.toXDR();
  }
}

export const passkeyClient = new PasskeyClient();
