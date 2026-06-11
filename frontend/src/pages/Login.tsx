import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Fingerprint, Loader2 } from 'lucide-react';
import { AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/ui/button';
import { passkeyClient } from '@/lib/passkey';
import { authStorage } from '@/utils/authStorage';

export default function Login() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  // Pre-warm so the WebAuthn prompt fires inside the activation window.
  useEffect(() => {
    passkeyClient.init().catch(() => {});
  }, []);

  async function login() {
    setBusy(true);
    try {
      const result = await passkeyClient.discoverLogin();
      authStorage.setToken(result.data.token);
      authStorage.setUser(result.data.user);
      navigate('/wallet');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in with the passkey on this device — no email needed."
      footer={
        <>
          Don&apos;t have a wallet yet?{' '}
          <Link to="/register" className="text-accent hover:underline font-medium">
            Create one
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="p-4 rounded-2xl bg-accent/10 border border-accent/20">
            <Fingerprint className="w-9 h-9 text-accent" />
          </div>
        </div>
        <Button variant="accent" size="lg" className="w-full" disabled={busy} onClick={login}>
          {busy ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Waiting for passkey…</>
          ) : (
            <><Fingerprint className="w-4 h-4" /> Log in with passkey</>
          )}
        </Button>
        <p className="text-[11px] text-muted-foreground text-center">
          Your browser will show the passkeys saved for this site. Pick one and confirm with biometrics.
        </p>
      </div>
    </AuthShell>
  );
}
