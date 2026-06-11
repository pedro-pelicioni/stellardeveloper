import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Fingerprint } from 'lucide-react';
import { Card } from '@/components/ui/card';

/** Centered, glowing auth card used by Register and Login. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4 relative overflow-hidden">
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-accent/10 rounded-full blur-3xl -z-10" />

      <div className="w-full max-w-md space-y-6 relative animate-fade-in-up">
        <Link to="/" className="flex flex-col items-center gap-2 group">
          <div className="p-3 rounded-2xl bg-accent/15 border border-accent/20 group-hover:scale-105 transition-transform">
            <Fingerprint className="w-7 h-7 text-accent" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-foreground">Passkey Wallet SDK</span>
        </Link>

        <Card className="bg-card/80 backdrop-blur-xl border-border p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </Card>

        {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
      </div>
    </div>
  );
}

export default AuthShell;
