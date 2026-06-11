# Security model

This document describes the trust boundaries, the authentication design, and the production hardening checklist. It is written to be read before you put this in front of real users or real money.

## Key custody

| Key | Where it lives | Who holds it |
|---|---|---|
| **Passkey private key** (secp256r1) | The device's secure enclave / cloud keychain | The user, only. Never sent anywhere. |
| **Smart-account contract** | On-chain (Soroban) | Controlled solely by the passkey, verified by the on-chain OZ WebAuthn verifier. |
| **OPERATIONS key** | Backend `.env` | The platform. Pays fee-bumps. **Not** a wallet signer — it cannot move user funds. |
| **JWT_SECRET** | Backend `.env` | The platform. Signs sessions. |

The platform **cannot** move a user's funds. Every transfer out of a smart wallet requires a fresh passkey signature that the on-chain verifier checks. The OPERATIONS key only sponsors fees.

## Authentication: why credential IDs are never trusted

A WebAuthn **credential ID is a public identifier**, not a secret. This template never treats it as a bearer token. Login works like this:

1. `GET /auth/passkey-login/discover` issues a **random 32-byte challenge** and stores it server-side (5-minute TTL, single-use).
2. The browser produces a WebAuthn **assertion**: the authenticator signs `authenticatorData || SHA-256(clientDataJSON)` with the passkey private key, after a biometric.
3. `POST /auth/passkey-login/discover` sends the full assertion. The backend (`src/utils/webauthnAssertion.js`) then verifies, in Node with `node:crypto` (OpenSSL):
   - `clientDataJSON.type === "webauthn.get"`
   - the challenge equals the one we issued (and consumes it — replay-proof)
   - `origin` matches `WEBAUTHN_ORIGIN`
   - `rpIdHash` equals `SHA-256(WEBAUTHN_RP_ID)`
   - the **User Present** and **User Verified** flags are set
   - the signature counter has not regressed (clone detection)
   - the **ECDSA P-256 signature is valid** against the stored public key

Only if all of these pass is a session issued. Possession of the private key — proven by a signature over our one-time challenge — is the authentication. Knowing a credential ID gets an attacker nothing.

> The public key is captured at registration: `smart-account-kit`'s `createWallet()` returns the raw 65-byte uncompressed secp256r1 point, which the client sends to `POST /auth/register` and the backend stores (`User.passkeyPublicKey`).

## Sessions

- **Access token**: short-lived JWT (HS256, 24h), kept **in memory** on the client (not `localStorage`) so an XSS payload can't read it. Checked on every request against a **logout blocklist that fails closed** — if the store is unavailable, requests are denied, not allowed.
- **Refresh token**: 64 random bytes, stored **hashed** (SHA-256) in the DB, 7-day life, delivered as an **httpOnly cookie** scoped to `/api/auth`. **Single-use with rotation**: each refresh revokes the old token and mints a new one. Re-use of an already-rotated token is treated as theft and **revokes the entire chain**.

## Fee sponsorship guardrails

- Every sponsored fee-bump is **capped at 5 XLM** (`MAX_SPONSORED_FEE_STROOPS`) to prevent draining the OPERATIONS account via inflated resource fees.
- The withdrawal submit path validates the signed XDR is a single `invokeHostFunction` before sponsoring.
- Relay + withdraw endpoints are rate-limited (`strictLimiter`, 10/min).

## The recovery caveat (read this)

This template ships **no account recovery**. The passkey is the only signer. Mitigations, in order of how much they matter:

1. **Cloud-synced passkeys.** Chrome (Google Password Manager) and Safari (iCloud Keychain) sync passkeys across a user's devices. The `BrowserGate` component blocks every other browser precisely so users don't create a passkey that's stranded on one device. **This is the primary safety net** and it's already wired up.
2. **Recovery signers (extension).** `smart-account-kit` supports adding an Ed25519 recovery signer (or a second passkey) to a smart account. Wiring an "add recovery key" flow is the recommended next step before holding meaningful value. It is intentionally out of scope here to keep the template focused.

If a user's only passkey is non-synced and the device is lost, the wallet is unrecoverable. Do not ship this for real value without addressing recovery.

## Production hardening checklist

- [ ] Serve over **HTTPS**; set `WEBAUTHN_RP_ID` to your registrable domain and `WEBAUTHN_ORIGIN` to the exact origin.
- [ ] Move the in-memory store to **Redis** (required if running >1 backend instance, so the blocklist + challenges are shared).
- [ ] Move from SQLite to **Postgres**.
- [ ] Add a strong, rotated `JWT_SECRET` from your secrets manager (not the auto-generated dev one).
- [ ] Add a **recovery flow** (recovery signer or multi-passkey) before holding real value.
- [ ] Restrict `CORS` `origin` to your exact frontend URL (already driven by `FRONTEND_URL`).
- [ ] Fund and monitor the OPERATIONS account; alert on low balance.
- [ ] Get a security review of the smart-account contract version and verifier you deploy against.
