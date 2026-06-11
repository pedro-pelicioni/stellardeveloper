# Passkey Wallet SDK

A **standalone, self-contained passkey (WebAuthn) + Stellar smart-wallet module**, extracted to be reused as a template across projects. It gives you the whole user-facing wallet identity stack — and nothing else:

- **Email-code onboarding** (no password, no seed phrase)
- A **passkey** (Face/Touch ID) that **deploys and controls a Stellar smart-account contract** (OpenZeppelin, on Soroban)
- **Usernameless biometric login**, with the WebAuthn assertion **verified server-side**
- **Gasless transactions** — the backend sponsors network fees
- The complete **React UI**: register, login, wallet, receive (QR), send

There is **no business logic** in here — no KYC, no trading, no roles. Just the wallet primitive, so you can build on top of it.

> The running app documents itself: open the home page (`/`) for a live, in-browser explanation of what the module does, what it doesn't, every limitation, and the full stack.

---

## Quick start (zero infra)

Requires **Node 20+** and **Chrome or Safari** (passkey requirement).

```bash
npm run setup     # installs everything, generates + Friendbot-funds a deployer key, creates the SQLite DB
npm run dev       # starts backend (:3000) + frontend (:5173)
```

Open **http://localhost:5173** and create a wallet.

In the default (zero-infra) mode:
- The database is a single SQLite file (`backend/prisma/dev.db`).
- The 6-digit email code is **printed to the backend console** (look for the boxed `Code:` line). No email provider needed.
- Login/challenge state lives in an in-memory store. No Redis needed.
- Everything runs on **Stellar testnet** with a deployer key funded automatically.

That's it — no Docker, no accounts, no API keys.

---

## Make it yours

This is a **starting point**, not a finished product. To turn it into your app:

| Change | Where |
|---|---|
| **App name / branding** | `frontend/src/components/AuthShell.tsx` + `BrowserGate.tsx`, the `<title>` in `frontend/index.html`, and `APP_NAME` in `frontend/src/lib/passkey.ts` |
| **Colors / theme** | the CSS custom properties in `frontend/src/index.css` (gold/navy by default) |
| **Your domain** (production passkeys) | `WEBAUTHN_RP_ID` + `WEBAUTHN_ORIGIN` in `backend/.env` — your registrable domain + exact HTTPS origin. `localhost` works for local dev only. |
| **Asset shown in the wallet** | `DEMO_ASSET_CODE` / `DEMO_ASSET_ISSUER` in `backend/.env` (testnet USDC by default) |
| **Add features** | thin controllers → services on the backend (`backend/src/routes` + `services`); pages under `frontend/src/pages` |

When you're ready to ship for real, see **[Going to production](#going-to-production)** (Postgres, Redis, real email, mainnet, HTTPS).

> ⚠️ Two things **must** travel with the repo or `npm install` breaks: the `vendor/*.tgz` tarballs (the smart-account engine — not on public npm) and the `.npmrc` files (`legacy-peer-deps=true`). They're committed; don't delete them.

---

## How it works

```
REGISTER
  email ──▶ POST /auth/email/start ──▶ 6-digit code (console)
  code  ──▶ POST /auth/email/verify ──▶ registrationToken
  passkey ──▶ kit.createWallet()  ─────────────────────────────┐
            (browser: create passkey + build deploy tx)        │ relayer
            POST /wallets/relay  ◀──────────────────────────────┘
            (backend fee-sponsors + submits the deploy)
  POST /auth/register { contractId, credentialId, publicKey, registrationToken }
            (backend verifies the contract exists on-chain, stores the key, issues a session)

LOGIN
  GET  /auth/passkey-login/discover ──▶ one-time challenge
  navigator passkey assertion (biometric)
  POST /auth/passkey-login/discover { assertion }
            (backend verifies the ECDSA-P256 signature against the stored key, issues a session)

SEND
  POST /wallets/withdraw/propose ──▶ unsigned SAC transfer XDR
  passkey signs the Soroban auth entry (biometric)
  POST /wallets/withdraw/submit ──▶ backend fee-sponsors + submits
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full diagram and [`docs/SECURITY.md`](docs/SECURITY.md) for the security model.

---

## Project structure

```
passkey SDK/
├── backend/                      # Express API
│   ├── prisma/schema.prisma      # User + RefreshToken (SQLite default)
│   ├── scripts/setup.mjs         # keygen + Friendbot + prisma db push
│   └── src/
│       ├── config/               # stellar.js · store.js (in-memory Redis stand-in) · prisma.js
│       ├── services/             # passkeyWallet · stellar · email
│       ├── utils/                # webauthnAssertion.js (ECDSA-P256 verify) · logger
│       ├── middleware/           # auth (JWT + refresh rotation) · rateLimit · validator
│       ├── controllers/          # authController · walletController
│       ├── routes/               # authRoutes · walletRoutes
│       └── app.js · index.js
│   └── vendor/                   # smart-account-kit-bindings (local tarball)
├── frontend/                     # React + Vite SPA
│   ├── src/
│   │   ├── lib/passkey.ts         # PasskeyClient — the core client
│   │   ├── lib/api.ts             # fetch client w/ silent 401→refresh
│   │   ├── components/ui/         # shadcn primitives
│   │   ├── components/wallet/     # Deposit/Withdraw dialogs
│   │   ├── pages/                 # Home (docs) · Register · Login · Wallet · Success
│   │   └── ...
│   └── vendor/                   # smart-account-kit + bindings (local tarballs)
└── package.json                  # root scripts: setup · dev · build
```

---

## Configuration

All config is in `backend/.env` and `frontend/.env` (created by `npm run setup` from the `.env.example` files). The important ones:

| Variable | Purpose |
|---|---|
| `WEBAUTHN_RP_ID` | Passkey domain scope. `localhost` for dev; your bare domain in prod. |
| `WEBAUTHN_ORIGIN` | Exact SPA origin (`http://localhost:5173`). Must match. |
| `ACCOUNT_WASM_HASH` | OZ smart-account contract WASM hash (testnet default provided). |
| `WEBAUTHN_VERIFIER_ADDRESS` | OZ on-chain WebAuthn verifier (testnet default provided). |
| `OPERATIONS_SECRET_KEY` | Deployer / fee sponsor. Auto-generated + funded on testnet. |
| `JWT_SECRET` | Session signing secret. Auto-generated. |
| `DATABASE_URL` | `file:./dev.db` (SQLite) by default. |
| `RESEND_API_KEY` | Optional — set to send real email instead of console codes. |
| `CHANNELS_API_KEY` | Optional — OZ Channels managed fee sponsorship. |
| `DEMO_ASSET_CODE` / `DEMO_ASSET_ISSUER` | The asset shown/withdrawn in the wallet (testnet USDC default). |

---

## Going to production

This template runs zero-infra on testnet. For production, flip these (no code changes, just config):

1. **Database → Postgres.** In `backend/prisma/schema.prisma` set `provider = "postgresql"` and point `DATABASE_URL` at your DB, then `npm --prefix backend exec prisma db push`.
2. **Cache → Redis.** Replace the in-memory `backend/src/config/store.js` with a Redis-backed implementation exposing the same functions (`storeEmailCode`, `verifyEmailCode`, `storeChallenge`, `consumeChallenge`, `blocklistToken`, `isTokenBlocklisted`). Required if you run more than one backend instance.
3. **Email → Resend.** Set `RESEND_API_KEY` + `EMAIL_FROM`.
4. **Network → mainnet.** Set `STELLAR_NETWORK=public`, provide a mainnet `SOROBAN_RPC_URL`, the **mainnet** `ACCOUNT_WASM_HASH` + `WEBAUTHN_VERIFIER_ADDRESS`, and fund the `OPERATIONS` account with real XLM.
5. **HTTPS + domain.** Serve over HTTPS, set `WEBAUTHN_RP_ID` to your registrable domain (e.g. `example.com`) and `WEBAUTHN_ORIGIN` to the exact `https://app.example.com`. Set `FRONTEND_URL` accordingly (drives CORS + the cookie `Secure` flag).

---

## Limitations

The honest, detailed list lives on the home page (`/`) and in [`docs/SECURITY.md`](docs/SECURITY.md). The headline ones:

- **Passkey sync = wallet survival.** No recovery signer ships here. If a passkey isn't synced to a cloud keychain and the device is lost, the wallet is gone. The app gates to Chrome/Safari for exactly this reason.
- **One passkey per account** (multi-device + recovery are documented extension points).
- **Single-node infra by default** (in-memory store + SQLite). Use Redis + Postgres to scale out.
- **Not audited.** Testnet defaults. A starting point, not a finished product.

---

## Why the `vendor/` tarballs

`smart-account-kit` (and its `smart-account-kit-bindings`) are the engine that turns a passkey into a Soroban smart account. They are **vendored local tarballs**, not published to public npm, so they must travel with the project. The `.npmrc` files set `legacy-peer-deps=true`, which is **required** for the install to resolve them. Don't delete `vendor/` or the `.npmrc` files.
