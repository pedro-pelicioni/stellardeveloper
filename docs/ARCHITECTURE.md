# Architecture

Two processes: a React SPA and a thin Express API. The engine that turns a passkey into a Stellar smart account is the vendored `smart-account-kit` (browser) + `smart-account-kit-bindings` (both sides). The on-chain pieces are OpenZeppelin's smart-account contract and WebAuthn verifier.

```
┌─────────────────────┐         ┌──────────────────────┐         ┌─────────────────────┐
│   React SPA (5173)  │  HTTPS  │  Express API (3000)  │  RPC    │   Stellar / Soroban │
│                     │ ───────▶│                      │ ───────▶│   (testnet)         │
│  smart-account-kit  │         │  passkeyWallet.svc   │         │  OZ smart-account   │
│  @simplewebauthn    │         │  webauthnAssertion   │         │  OZ WebAuthn verifier│
│  shadcn / Tailwind  │◀─────── │  Prisma (SQLite)     │◀─────── │  Horizon / Friendbot│
└─────────────────────┘  JSON   │  in-memory store     │ submit  └─────────────────────┘
         │                       └──────────────────────┘
   secure enclave
  (passkey private key — never leaves the device)
```

## Registration sequence

```
SPA                         API                          Soroban
 │  POST /auth/email/start    │                              │
 │ ─────────────────────────▶ │  store code (10m), send      │
 │                            │  (console or Resend)         │
 │  POST /auth/email/verify   │                              │
 │ ─────────────────────────▶ │  check code → registrationToken (JWT, 15m)
 │ ◀───────────────────────── │                              │
 │  kit.createWallet()        │                              │
 │   ├ navigator.credentials.create()  (biometric)           │
 │   ├ build deploy tx (deterministic shared deployer)       │
 │   └ POST /wallets/relay { xdr } ─▶ sendTransaction ──────▶ │ deploy contract
 │                            │      (fee-bump / Channels)    │  (fee sponsored)
 │  POST /auth/register       │                              │
 │   { contractId, credentialId, publicKey, registrationToken }
 │ ─────────────────────────▶ │  verify registrationToken    │
 │                            │  contractExists(contractId) ▶│ getLedgerEntries
 │                            │  User.create(...)            │
 │                            │  issue JWT + refresh cookie  │
 │ ◀───────────────────────── │                              │
```

## Login sequence

```
SPA                         API
 │  GET /auth/passkey-login/discover                          
 │ ─────────────────────────▶ │  random challenge, store (5m, one-time)
 │ ◀───────────────────────── │  { challenge, rpId }
 │  navigator assertion (biometric over challenge)
 │  POST /auth/passkey-login/discover { assertion }
 │ ─────────────────────────▶ │  find user by credentialId
 │                            │  consume challenge (replay-proof)
 │                            │  verifyAssertion()  ── node:crypto ECDSA-P256
 │                            │  issue JWT + refresh cookie
 │ ◀───────────────────────── │
```

## Send (withdraw) sequence

```
SPA                         API                          Soroban
 │  POST /wallets/withdraw/propose { destination, amount }   │
 │ ─────────────────────────▶ │  build SAC transfer (ops as  │
 │                            │  source), simulate+assemble  │
 │ ◀──── unsigned xdr ─────── │                              │
 │  passkeyClient.signTransaction(xdr)                        │
 │   └ kit.signAuthEntry()  (biometric on the wallet's auth entry)
 │  POST /wallets/withdraw/submit { signed xdr }             │
 │ ─────────────────────────▶ │  validate → sendTransaction ▶│ transfer (fee sponsored)
 │ ◀──── { hash } ─────────── │                              │
```

## Why deploys are gasless without an API key

`smart-account-kit` signs the deploy with a **deterministic, shared deployer** keypair (`hash("openzeppelin-smart-account-kit")`) and submits it via `sendXdr({ xdr })` to the relay. The backend's `sendTransaction` tries OZ Channels first; with no `CHANNELS_API_KEY` it falls back to a **self-sponsored fee-bump** paid by the `OPERATIONS` account (capped at 5 XLM). So the only requirement for working deploys on testnet is a funded `OPERATIONS` key — which `npm run setup` provides.

## Data model

| Model | Fields | Notes |
|---|---|---|
| `User` | `email` (unique), `emailVerified`, `stellarContractId`, `passkeyCredentialId` (unique), `passkeyPublicKey` (raw 65-byte secp256r1), `passkeyCounter`, `passkeyEcosystem`, `lastLogin` | One primary passkey + its smart wallet. |
| `RefreshToken` | `tokenHash` (unique), `userId`, `expiresAt`, `revokedAt`, `replacedBy` | Rotating, single-use, chained. |

Ephemeral state (email codes, login challenges, JWT blocklist) lives in `config/store.js` — an in-memory TTL map that mirrors a Redis interface for easy production swap.

## Component map

| Concern | File |
|---|---|
| Browser passkey + wallet | `frontend/src/lib/passkey.ts` |
| API client (silent refresh) | `frontend/src/lib/api.ts` |
| Session/token storage | `frontend/src/utils/authStorage.ts` |
| Smart-wallet deploy / relay / balances | `backend/src/services/passkeyWallet.service.js` |
| Assertion verification (ECDSA-P256) | `backend/src/utils/webauthnAssertion.js` |
| Session (JWT + refresh rotation) | `backend/src/middleware/auth.js` |
| Ephemeral store (Redis stand-in) | `backend/src/config/store.js` |
| Stellar/Soroban config + keys | `backend/src/config/stellar.js` |
