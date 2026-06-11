/**
 * One-shot zero-config setup. Run via `npm run setup` from the repo root.
 *
 *   1. Generates JWT_SECRET (if missing).
 *   2. Generates an OPERATIONS (deployer / fee-sponsor) keypair and funds the
 *      public key via Friendbot on testnet (if missing).
 *   3. Writes backend/.env and frontend/.env (preserving any values you set).
 *   4. Creates the SQLite database (prisma db push).
 *
 * Idempotent: re-running keeps existing secrets and only fills blanks.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { Keypair } from '@stellar/stellar-sdk';

const __dirname = dirname(fileURLToPath(import.meta.url));
const backendDir = resolve(__dirname, '..');
const frontendDir = resolve(backendDir, '../frontend');

const backendEnvPath = resolve(backendDir, '.env');
const backendExamplePath = resolve(backendDir, '.env.example');
const frontendEnvPath = resolve(frontendDir, '.env');
const frontendExamplePath = resolve(frontendDir, '.env.example');

function parseEnv(text) {
  const map = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m) map[m[1]] = m[2].replace(/^["']|["']$/g, '').replace(/\s+#.*$/, '').trim();
  }
  return map;
}

/** Merge generated/existing values into the example template, preserving comments. */
function renderEnv(exampleText, values) {
  return exampleText
    .split('\n')
    .map((line) => {
      const m = line.match(/^([A-Z0-9_]+)=/);
      if (m && values[m[1]] !== undefined && values[m[1]] !== '') {
        const v = values[m[1]];
        const quoted = v.includes(' ') && !v.startsWith('"') ? `"${v}"` : v;
        return `${m[1]}=${quoted}`;
      }
      return line;
    })
    .join('\n');
}

console.log('\n🔧  Passkey Wallet SDK — setup\n');

// --- backend .env ----------------------------------------------------------
const backendExample = readFileSync(backendExamplePath, 'utf8');
const existing = existsSync(backendEnvPath) ? parseEnv(readFileSync(backendEnvPath, 'utf8')) : {};

if (!existing.JWT_SECRET) {
  existing.JWT_SECRET = randomBytes(48).toString('base64url');
  console.log('✓ Generated JWT_SECRET');
} else {
  console.log('• JWT_SECRET already set — keeping it');
}

if (!existing.OPERATIONS_SECRET_KEY) {
  const kp = Keypair.random();
  existing.OPERATIONS_PUBLIC_KEY = kp.publicKey();
  existing.OPERATIONS_SECRET_KEY = kp.secret();
  console.log(`✓ Generated OPERATIONS keypair: ${kp.publicKey()}`);

  const network = (existing.STELLAR_NETWORK || parseEnv(backendExample).STELLAR_NETWORK || 'testnet').toLowerCase();
  if (network === 'testnet') {
    process.stdout.write('  Funding via Friendbot… ');
    try {
      const res = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(kp.publicKey())}`);
      console.log(res.ok ? 'done ✓' : `failed (HTTP ${res.status}) — fund it manually`);
    } catch (err) {
      console.log(`failed (${err.message}) — fund it manually at https://friendbot.stellar.org`);
    }
  } else {
    console.log(`  ⚠ Network is "${network}" — fund ${kp.publicKey()} with XLM yourself.`);
  }
} else {
  console.log(`• OPERATIONS keypair already set (${existing.OPERATIONS_PUBLIC_KEY || 'unknown'}) — keeping it`);
}

writeFileSync(backendEnvPath, renderEnv(backendExample, existing));
console.log(`✓ Wrote ${backendEnvPath}`);

// --- frontend .env ---------------------------------------------------------
if (existsSync(frontendExamplePath)) {
  const feExisting = existsSync(frontendEnvPath) ? parseEnv(readFileSync(frontendEnvPath, 'utf8')) : {};
  writeFileSync(frontendEnvPath, renderEnv(readFileSync(frontendExamplePath, 'utf8'), feExisting));
  console.log(`✓ Wrote ${frontendEnvPath}`);
}

// --- database --------------------------------------------------------------
console.log('\n📦  Creating SQLite database (prisma db push)…\n');
const prisma = spawnSync('npx', ['prisma', 'db', 'push'], {
  cwd: backendDir,
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: existing.DATABASE_URL || 'file:./dev.db' },
  shell: process.platform === 'win32',
});
if (prisma.status !== 0) {
  console.error('\n✗ prisma db push failed. Run `npm --prefix backend exec prisma db push` manually.');
  process.exit(1);
}

console.log('\n✅  Setup complete. Start everything with:  npm run dev\n');
