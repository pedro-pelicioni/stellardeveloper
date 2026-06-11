import { Link } from 'react-router-dom';
import { CheckCircle2, Fingerprint, Wallet as WalletIcon } from 'lucide-react';
import { AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/ui/button';

export default function RegistrationSuccess() {
  return (
    <AuthShell title="Your wallet is live" subtitle="A Stellar smart account, controlled only by your passkey.">
      <div className="space-y-6">
        <div className="flex justify-center">
          <div className="p-4 rounded-full bg-success/15 border border-success/25">
            <CheckCircle2 className="w-10 h-10 text-success" />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3 text-sm">
          <div className="flex items-start gap-3">
            <Fingerprint className="w-4 h-4 text-accent mt-0.5 shrink-0" />
            <p className="text-muted-foreground">
              <span className="text-foreground font-medium">Log in once now</span> to confirm your passkey was
              saved to your device/cloud keychain. If it didn&apos;t save, you&apos;ll find out immediately —
              not later when it matters.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <Button asChild variant="accent" size="lg" className="w-full">
            <Link to="/wallet">
              <WalletIcon className="w-4 h-4" /> Go to my wallet
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg" className="w-full">
            <Link to="/login">Test login with my passkey</Link>
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
