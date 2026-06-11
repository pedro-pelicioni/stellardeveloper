import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Ban,
  Check,
  Fingerprint,
  KeyRound,
  Layers,
  Mail,
  ShieldCheck,
  Sparkles,
  Wallet as WalletIcon,
  X,
  Zap,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const NETWORK = import.meta.env.VITE_STELLAR_NETWORK || 'testnet';

function Section({ id, eyebrow, title, subtitle, children }: { id?: string; eyebrow?: string; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section id={id} className="max-w-5xl mx-auto px-4 py-14 sm:py-20">
      <div className="max-w-2xl mb-10">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-widest text-accent mb-2">{eyebrow}</p>}
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{title}</h2>
        {subtitle && <p className="mt-3 text-muted-foreground leading-relaxed">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function Pill({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/40 px-3.5 py-1.5 text-sm text-foreground/90">
      <span className="text-accent">{icon}</span>
      {children}
    </div>
  );
}

function FlowCard({ step, icon, title, children }: { step: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="relative p-6 bg-card/70 border-border overflow-hidden">
      <span className="absolute -right-3 -top-4 text-7xl font-bold text-accent/10 select-none">{step}</span>
      <div className="relative space-y-3">
        <div className="inline-flex p-2.5 rounded-xl bg-accent/15 border border-accent/20 text-accent">{icon}</div>
        <h3 className="font-semibold text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{children}</p>
      </div>
    </Card>
  );
}

function YesItem({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <Check className="w-4 h-4 text-success mt-0.5 shrink-0" />
      <span className="text-sm text-foreground/90">{children}</span>
    </li>
  );
}

function NoItem({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <X className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
      <span className="text-sm text-muted-foreground">{children}</span>
    </li>
  );
}

function LimitItem({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-secondary/30 p-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{children}</p>
    </div>
  );
}

function TechGroup({ title, items }: { title: string; items: Array<[string, string]> }) {
  return (
    <Card className="p-5 bg-card/70 border-border">
      <h3 className="text-sm font-semibold text-accent uppercase tracking-wider mb-3">{title}</h3>
      <ul className="space-y-2.5">
        {items.map(([name, role]) => (
          <li key={name} className="text-sm">
            <span className="font-mono text-foreground/90">{name}</span>
            <span className="text-muted-foreground"> — {role}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Endpoint({ method, path, note }: { method: string; path: string; note: string }) {
  const color =
    method === 'GET' ? 'text-success' : method === 'POST' ? 'text-accent' : 'text-muted-foreground';
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 py-2.5 border-b border-border/60 last:border-0">
      <div className="flex items-center gap-3 sm:w-80 shrink-0">
        <span className={`font-mono text-xs font-bold w-10 ${color}`}>{method}</span>
        <span className="font-mono text-xs text-foreground/90">{path}</span>
      </div>
      <span className="text-xs text-muted-foreground">{note}</span>
    </div>
  );
}

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-20 border-b border-border/50 backdrop-blur-md bg-background/70">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-accent/15 border border-accent/20">
              <Fingerprint className="w-5 h-5 text-accent" />
            </div>
            <span className="font-semibold tracking-tight">Passkey Wallet SDK</span>
          </div>
          <nav className="flex items-center gap-1 sm:gap-3">
            <a href="#how" className="hidden sm:inline text-sm text-muted-foreground hover:text-foreground px-2">How it works</a>
            <a href="#limits" className="hidden sm:inline text-sm text-muted-foreground hover:text-foreground px-2">Limitations</a>
            <a href="#stack" className="hidden sm:inline text-sm text-muted-foreground hover:text-foreground px-2">Stack</a>
            <Button asChild size="sm" variant="ghost"><Link to="/login">Log in</Link></Button>
            <Button asChild size="sm" variant="accent"><Link to="/register">Try it</Link></Button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[600px] bg-accent/10 rounded-full blur-3xl -z-10" />
        <div className="max-w-5xl mx-auto px-4 pt-16 pb-12 sm:pt-24 sm:pb-16 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs text-accent mb-6">
            <Sparkles className="w-3.5 h-3.5" /> Live demo · Stellar {NETWORK}
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-foreground leading-[1.05]">
            Wallets your users unlock <br className="hidden sm:block" />
            with <span className="text-gradient-accent">Face ID</span>.
          </h1>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            An isolated, reusable module: email-code onboarding, a passkey (WebAuthn) that deploys and
            controls a Stellar smart-account contract, biometric login verified server-side, and gasless
            transactions. No passwords. No seed phrases.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <Button asChild size="lg" variant="accent">
              <Link to="/register"><Fingerprint className="w-4 h-4" /> Create a wallet <ArrowRight className="w-4 h-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/login">Log in with a passkey</Link>
            </Button>
          </div>
          <div className="mt-10 flex flex-wrap gap-2.5 justify-center">
            <Pill icon={<KeyRound className="w-4 h-4" />}>No passwords</Pill>
            <Pill icon={<WalletIcon className="w-4 h-4" />}>No seed phrase</Pill>
            <Pill icon={<Zap className="w-4 h-4" />}>Gasless (sponsored fees)</Pill>
            <Pill icon={<ShieldCheck className="w-4 h-4" />}>Assertions verified server-side</Pill>
          </div>
        </div>
      </section>

      {/* How it works */}
      <Section id="how" eyebrow="In practice" title="What the module does, end to end" subtitle="Three flows. Each one is wired and working in this demo — try them above.">
        <div className="grid sm:grid-cols-3 gap-4">
          <FlowCard step={1} icon={<Mail className="w-5 h-5" />} title="Register → wallet">
            Verify an email with a 6-digit code, then create a device passkey. That single biometric
            ceremony <span className="text-foreground/90">deploys an OpenZeppelin smart-account contract</span> on
            Soroban whose only signer is the passkey. The backend confirms the contract exists on-chain before
            saving the account.
          </FlowCard>
          <FlowCard step={2} icon={<Fingerprint className="w-5 h-5" />} title="Log in (usernameless)">
            The browser shows the passkeys saved for this site. You pick one and confirm with biometrics. The
            backend <span className="text-foreground/90">verifies the WebAuthn signature</span> against the stored
            public key and issues a JWT + a rotating, httpOnly refresh cookie.
          </FlowCard>
          <FlowCard step={3} icon={<Zap className="w-5 h-5" />} title="Sign &amp; send">
            To move funds, the passkey signs the Soroban authorization entry. The backend{' '}
            <span className="text-foreground/90">sponsors the network fee</span> (fee-bump or OZ Channels) and
            submits — so users never need to hold XLM for gas.
          </FlowCard>
        </div>
      </Section>

      {/* Does / Doesn't */}
      <Section eyebrow="Scope" title="What it does — and what it deliberately doesn’t" subtitle="This is a clean identity + wallet primitive. Everything app-specific was stripped out so you can build on top of it.">
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="p-6 bg-card/70 border-success/20">
            <div className="flex items-center gap-2 mb-4">
              <Check className="w-5 h-5 text-success" />
              <h3 className="font-semibold text-foreground">It does</h3>
            </div>
            <ul className="space-y-3">
              <YesItem>Passwordless onboarding: email one-time code + a device passkey.</YesItem>
              <YesItem>Deploys a real, passkey-controlled Stellar smart-account contract (Soroban).</YesItem>
              <YesItem>Usernameless biometric login with the assertion verified server-side (ECDSA P-256).</YesItem>
              <YesItem>Gasless transactions: the backend sponsors fees (self fee-bump, or OZ Channels).</YesItem>
              <YesItem>Receive (QR) and send a Stellar asset, signed by the passkey.</YesItem>
              <YesItem>Sessions: in-memory access token + rotating httpOnly refresh cookie + logout revocation.</YesItem>
              <YesItem>The full UI: branded, dark, responsive, with the unsupported-browser gate.</YesItem>
            </ul>
          </Card>
          <Card className="p-6 bg-card/70 border-destructive/20">
            <div className="flex items-center gap-2 mb-4">
              <Ban className="w-5 h-5 text-destructive" />
              <h3 className="font-semibold text-foreground">It does not</h3>
            </div>
            <ul className="space-y-3">
              <NoItem>No password, seed phrase, or private-key export — the passkey is the only signer.</NoItem>
              <NoItem>No account recovery / social recovery / Ed25519 recovery signer wired up (the kit supports it; not included here).</NoItem>
              <NoItem>No multi-device passkey enrollment UI — one primary passkey per account in this template.</NoItem>
              <NoItem>No KYC/AML, fiat on/off-ramp, trading, yield, or any business logic.</NoItem>
              <NoItem>No multi-tenant roles or admin panel.</NoItem>
              <NoItem>No real email by default — codes print to the server console until you add a Resend key.</NoItem>
              <NoItem>Not audited; ships with testnet defaults. Treat as a starting point, not a production release.</NoItem>
            </ul>
          </Card>
        </div>
      </Section>

      {/* Limitations */}
      <Section id="limits" eyebrow="Read this" title="Limitations &amp; constraints — in detail" subtitle="The honest list. Most of these are inherent to passkeys + smart wallets, not bugs — know them before you ship.">
        <div className="grid sm:grid-cols-2 gap-3">
          <LimitItem title="Passkey sync = wallet survival">
            If the passkey is <em>not</em> synced to a cloud keychain (Google Password Manager / iCloud Keychain)
            and the device is lost, the wallet is unrecoverable — there is no recovery signer in this template.
            This is the single biggest risk. The app gates to Chrome/Safari for exactly this reason.
          </LimitItem>
          <LimitItem title="Browser support is narrow">
            Only Chrome and Safari are allowed. Other browsers either don’t sync passkeys or risk stranding them
            on one device. The <span className="font-mono text-xs">BrowserGate</span> blocks them up front.
          </LimitItem>
          <LimitItem title="One passkey per account">
            The schema stores a single primary credential. Multi-device enrollment (add a second passkey, recovery
            signers) is a documented extension point, not built in.
          </LimitItem>
          <LimitItem title="Login trusts no credential id">
            The server verifies the actual WebAuthn assertion signature against the stored public key over a
            one-time, server-issued challenge. Credential ids are treated as public identifiers, never as bearer
            tokens.
          </LimitItem>
          <LimitItem title="Fee sponsorship needs a funded key">
            A funded <span className="font-mono text-xs">OPERATIONS</span> account pays the fee-bump for every
            sponsored deploy/transfer (capped at 5 XLM each). On testnet, <span className="font-mono text-xs">npm run setup</span> funds it via Friendbot. OZ Channels is optional.
          </LimitItem>
          <LimitItem title="Single-node infra by default">
            Email codes, login challenges, and the JWT logout blocklist live in an in-memory store — fine for one
            backend process. Run multiple instances? Back it with Redis (drop-in). SQLite is single-writer; swap
            Postgres for production.
          </LimitItem>
          <LimitItem title="WebAuthn origin rules">
            <span className="font-mono text-xs">localhost</span> works without HTTPS. Any other host needs HTTPS
            and an <span className="font-mono text-xs">rpId</span> set to your registrable domain — and a passkey
            is bound to that exact domain.
          </LimitItem>
          <LimitItem title="Vendored engine">
            <span className="font-mono text-xs">smart-account-kit</span> and its bindings ship as local tarballs
            (not on public npm). They must travel with the project, alongside{' '}
            <span className="font-mono text-xs">legacy-peer-deps=true</span>.
          </LimitItem>
        </div>
      </Section>

      {/* Stack */}
      <Section id="stack" eyebrow="Everything used" title="Under the hood — detail by detail" subtitle="The complete dependency and infrastructure surface of this module.">
        <div className="grid sm:grid-cols-2 gap-4">
          <TechGroup
            title="Frontend"
            items={[
              ['react / react-dom 19', 'UI'],
              ['react-router-dom 7', 'routing'],
              ['vite + typescript', 'build / types'],
              ['tailwindcss v4', 'styling tokens (gold/navy theme)'],
              ['shadcn/ui + @radix-ui', 'button, card, dialog, input, label, tabs primitives'],
              ['@simplewebauthn/browser', 'WebAuthn registration + assertion ceremonies'],
              ['@stellar/stellar-sdk', 'XDR build / re-sign on the client'],
              ['smart-account-kit (vendored)', 'passkey → Soroban smart-account engine'],
              ['lucide-react · sonner · qrcode', 'icons · toasts · receive QR'],
            ]}
          />
          <TechGroup
            title="Backend"
            items={[
              ['express', 'HTTP server + routing'],
              ['prisma + sqlite', 'user / refresh-token store (Postgres-ready)'],
              ['jsonwebtoken', 'access tokens + registration token'],
              ['node:crypto', 'ECDSA P-256 assertion verification (no extra lib)'],
              ['helmet · cors · cookie-parser', 'hardening / cross-origin / cookies'],
              ['express-rate-limit · express-validator', 'abuse limits / input validation'],
              ['@stellar/stellar-sdk', 'deploy, simulate, fee-bump, submit'],
              ['smart-account-kit-bindings (vendored)', 'OZ smart-account deploy XDR'],
              ['@openzeppelin/relayer-plugin-channels', 'optional managed fee sponsorship'],
              ['resend', 'optional real email (console fallback)'],
            ]}
          />
          <TechGroup
            title={`On-chain · Stellar ${NETWORK}`}
            items={[
              ['OZ smart-account WASM', 'the wallet contract (hash in .env)'],
              ['OZ WebAuthn verifier', 'verifies passkey signatures on-chain'],
              ['Soroban RPC + Horizon', 'simulate / submit / balances'],
              ['Friendbot', 'funds the deployer key on testnet'],
              ['Stellar Asset Contract (SAC)', 'balances + transfers of the demo asset'],
            ]}
          />
          <TechGroup
            title="Security model"
            items={[
              ['secp256r1 / ES256 passkey', 'private key never leaves the secure enclave'],
              ['server-side assertion verify', 'signature checked over a one-time challenge'],
              ['in-memory access token', 'not in localStorage → XSS-resistant'],
              ['rotating refresh cookie', 'httpOnly, single-use, replay-revokes the chain'],
              ['logout blocklist', 'fails closed if the store is unavailable'],
              ['5 XLM sponsored-fee cap', 'guards the sponsor account from drain'],
            ]}
          />
        </div>
      </Section>

      {/* API */}
      <Section eyebrow="API surface" title="The endpoints" subtitle="Everything the frontend talks to. Auth endpoints are rate-limited; the relay is fee-sponsored.">
        <Card className="p-5 bg-card/70 border-border">
          <Endpoint method="GET" path="/api/auth/config" note="SmartAccountKit network config (rpc, wasm hash, verifier, rpId)" />
          <Endpoint method="POST" path="/api/auth/email/start" note="send a 6-digit verification code" />
          <Endpoint method="POST" path="/api/auth/email/verify" note="exchange the code for a short-lived registration token" />
          <Endpoint method="POST" path="/api/auth/register" note="persist the wallet + passkey, issue a session" />
          <Endpoint method="GET" path="/api/auth/passkey-login/discover" note="issue a one-time login challenge" />
          <Endpoint method="POST" path="/api/auth/passkey-login/discover" note="verify the assertion, issue a session" />
          <Endpoint method="POST" path="/api/auth/refresh" note="rotate the refresh cookie into a fresh access token" />
          <Endpoint method="POST" path="/api/auth/logout" note="blocklist the token + clear the cookie" />
          <Endpoint method="POST" path="/api/wallets/relay" note="PUBLIC fee-sponsorship relay (the kit submits deploys here)" />
          <Endpoint method="GET" path="/api/wallets/status" note="wallet address + balances" />
          <Endpoint method="POST" path="/api/wallets/withdraw/propose" note="build the unsigned transfer to be passkey-signed" />
          <Endpoint method="POST" path="/api/wallets/withdraw/submit" note="submit the passkey-signed, fee-sponsored transfer" />
        </Card>
      </Section>

      {/* Footer */}
      <footer className="border-t border-border/60">
        <div className="max-w-5xl mx-auto px-4 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Layers className="w-4 h-4" />
            Passkey Wallet SDK · extracted as a standalone template · Stellar {NETWORK}
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm" variant="ghost"><Link to="/login">Log in</Link></Button>
            <Button asChild size="sm" variant="accent"><Link to="/register">Create a wallet</Link></Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
