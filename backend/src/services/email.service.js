/**
 * Email service.
 *
 * Zero-infra default: if RESEND_API_KEY is not set, the verification code is
 * printed to the server console (look for the boxed CODE line). Set a Resend
 * API key to send real email — nothing else changes.
 */
import { randomInt } from 'node:crypto';
import logger from '../utils/logger.js';

const log = logger.scope('Email');

const FROM = process.env.EMAIL_FROM || 'Passkey SDK <onboarding@resend.dev>';

let _resend = null;
async function getResend() {
  if (!process.env.RESEND_API_KEY) return null;
  if (_resend) return _resend;
  const { Resend } = await import('resend');
  _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

/** Cryptographically-random 6-digit code (no modulo bias). */
export function generate6DigitCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function consoleBox(title, lines) {
  const width = Math.max(title.length, ...lines.map((l) => l.length)) + 4;
  const bar = '─'.repeat(width);
  // eslint-disable-next-line no-console
  console.log(
    [
      '',
      `┌${bar}┐`,
      `│  ${title.padEnd(width - 2)}│`,
      `├${bar}┤`,
      ...lines.map((l) => `│  ${l.padEnd(width - 2)}│`),
      `└${bar}┘`,
      '',
    ].join('\n')
  );
}

export class EmailService {
  static async send6DigitVerificationCode(email, code) {
    const resend = await getResend();
    if (!resend) {
      consoleBox('PASSKEY SDK — EMAIL VERIFICATION', [
        `To:   ${email}`,
        `Code: ${code}`,
        `(valid 10 minutes — set RESEND_API_KEY to send real email)`,
      ]);
      return { delivered: 'console' };
    }
    await resend.emails.send({
      from: FROM,
      to: email,
      subject: `Your verification code: ${code}`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto">
        <h2 style="margin:0 0 8px">Confirm your email</h2>
        <p style="color:#555">Enter this code to finish creating your passkey wallet:</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:700;margin:16px 0">${code}</p>
        <p style="color:#999;font-size:13px">This code expires in 10 minutes. If you didn't request it, ignore this email.</p>
      </div>`,
    });
    return { delivered: 'resend' };
  }

  static async sendWelcomeEmail(email) {
    const resend = await getResend();
    if (!resend) {
      log.info(`(welcome email for ${email} — console mode, not sent)`);
      return { delivered: 'console' };
    }
    try {
      await resend.emails.send({
        from: FROM,
        to: email,
        subject: 'Your passkey wallet is ready',
        html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto">
          <h2>Welcome 👋</h2>
          <p>Your Stellar smart wallet was created and is controlled by your passkey on this device.</p>
        </div>`,
      });
    } catch (err) {
      log.warn(`welcome email failed (non-fatal): ${err.message}`);
    }
    return { delivered: 'resend' };
  }
}
