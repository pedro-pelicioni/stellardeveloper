import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Fingerprint, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { AuthShell } from '@/components/AuthShell';
import { OtpInput } from '@/components/OtpInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { passkeyClient } from '@/lib/passkey';
import { authStorage } from '@/utils/authStorage';

const API_URL = import.meta.env.VITE_API_URL || '/api';

type Step = 'email' | 'code' | 'passkey';

function detectEcosystem(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || /Mac/.test(navigator.platform || '')) return 'apple';
  if (/Android/.test(ua)) return 'google';
  if (/Windows/.test(ua)) return 'windows_local';
  return 'other';
}

export default function Register() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Pre-warm the kit when we reach the passkey step so the WebAuthn ceremony
  // fires inside Chrome's transient-activation window on the button click.
  useEffect(() => {
    if (step === 'passkey') passkeyClient.init().catch(() => {});
  }, [step]);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  function startResendCooldown() {
    setResendIn(60);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setResendIn((s) => {
        if (s <= 1 && timerRef.current) clearInterval(timerRef.current);
        return Math.max(0, s - 1);
      });
    }, 1000);
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      toast.error('Enter a valid email address');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/auth/email/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not send code');
      toast.success('Code sent — check the server console in dev mode');
      setStep('code');
      startResendCooldown();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(value?: string) {
    const codeToCheck = value ?? code;
    if (codeToCheck.length !== 6) return;
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/auth/email/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: codeToCheck }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Invalid code');
      setRegistrationToken(data.registrationToken);
      setStep('passkey');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed');
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function createPasskeyWallet() {
    setBusy(true);
    try {
      // 1. Create the passkey + deploy the smart wallet (client-side ceremony).
      const { credentialId, contractId, publicKey } = await passkeyClient.register(email);

      // 2. Persist the account on the backend.
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email,
          contractId,
          credentialId,
          publicKey,
          passkeyEcosystem: detectEcosystem(),
          registrationToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Registration failed');

      authStorage.setToken(data.data.token);
      authStorage.setUser(data.data.user);
      navigate('/success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create your wallet';
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={step === 'email' ? 'Create your wallet' : step === 'code' ? 'Verify your email' : 'Add your passkey'}
      subtitle={
        step === 'email'
          ? 'Email + a passkey. No password, no seed phrase.'
          : step === 'code'
            ? `We sent a 6-digit code to ${email}`
            : 'Your wallet will be controlled by this device’s Face/Touch ID.'
      }
      footer={
        <>
          Already have a wallet?{' '}
          <Link to="/login" className="text-accent hover:underline font-medium">
            Log in
          </Link>
        </>
      }
    >
      {step === 'email' && (
        <form onSubmit={sendCode} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9 h-11"
                autoFocus
              />
            </div>
          </div>
          <Button type="submit" variant="accent" size="lg" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Continue <ArrowRight className="w-4 h-4" /></>}
          </Button>
        </form>
      )}

      {step === 'code' && (
        <div className="space-y-5">
          <OtpInput value={code} onChange={setCode} onComplete={verifyCode} disabled={busy} />
          <Button variant="accent" size="lg" className="w-full" disabled={busy || code.length !== 6} onClick={() => verifyCode()}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ShieldCheck className="w-4 h-4" /> Verify</>}
          </Button>
          <div className="text-center text-sm text-muted-foreground">
            {resendIn > 0 ? (
              <span>Resend code in {resendIn}s</span>
            ) : (
              <button onClick={() => sendCode()} className="text-accent hover:underline" disabled={busy}>
                Resend code
              </button>
            )}
          </div>
        </div>
      )}

      {step === 'passkey' && (
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="p-4 rounded-2xl bg-accent/10 border border-accent/20">
              <Fingerprint className="w-9 h-9 text-accent" />
            </div>
            <p className="text-sm text-muted-foreground text-center max-w-xs">
              Tap below and confirm with your fingerprint or face. This creates your passkey and deploys
              your smart wallet on Stellar — gas-free.
            </p>
          </div>
          <Button variant="accent" size="lg" className="w-full" disabled={busy} onClick={createPasskeyWallet}>
            {busy ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Creating your wallet…</>
            ) : (
              <><Fingerprint className="w-4 h-4" /> Create passkey &amp; wallet</>
            )}
          </Button>
          <p className="text-[11px] text-muted-foreground text-center">
            Deploying the smart account can take a few seconds — keep this tab open.
          </p>
        </div>
      )}
    </AuthShell>
  );
}
