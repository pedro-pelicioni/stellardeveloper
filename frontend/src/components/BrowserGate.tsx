import { useMemo, type ReactNode } from 'react';
import { AlertTriangle, Globe } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

type SupportedBrowser = 'chrome' | 'safari';

interface BrowserInfo {
  browser: SupportedBrowser | 'unsupported';
  name: string;
}

function detectBrowser(): BrowserInfo {
  const ua = navigator.userAgent;
  // Safari: has Safari/ but not Chrome/ (Chrome's UA also contains "Safari").
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua) && !/CriOS/.test(ua)) {
    return { browser: 'safari', name: 'Safari' };
  }
  // Chrome (desktop or iOS CriOS) — exclude Edge, Opera.
  if ((/Chrome\//.test(ua) || /CriOS/.test(ua)) && !/Edg/.test(ua) && !/OPR/.test(ua)) {
    return { browser: 'chrome', name: 'Google Chrome' };
  }
  const match = ua.match(/(Firefox|Edg|OPR|Opera|Brave|Vivaldi|Samsung)/);
  return {
    browser: 'unsupported',
    name: match?.[1]?.replace('Edg', 'Edge').replace('OPR', 'Opera') || 'your browser',
  };
}

/**
 * Gates the app to browsers whose passkeys sync to a cloud keychain (Chrome via
 * Google Password Manager, Safari via iCloud Keychain). Passkeys created in other
 * browsers can get stranded on one device — which, for a wallet, means lost funds.
 */
export function BrowserGate({ children }: { children: ReactNode }) {
  const browserInfo = useMemo(() => detectBrowser(), []);

  if (browserInfo.browser !== 'unsupported') return <>{children}</>;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8 relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-accent/15 rounded-full blur-3xl -z-10" />

        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold tracking-tighter text-foreground">Passkey Wallet SDK</h1>
          <p className="text-muted-foreground">Passkey-controlled Stellar smart wallets</p>
        </div>

        <Card className="border-accent/30 bg-card/90 backdrop-blur-xl">
          <CardHeader className="text-center pb-2">
            <div className="flex justify-center mb-3">
              <div className="p-3 bg-accent/20 rounded-full">
                <AlertTriangle className="w-8 h-8 text-accent" />
              </div>
            </div>
            <CardTitle className="text-foreground text-xl">Unsupported browser</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm text-muted-foreground text-center leading-relaxed">
              This demo uses <strong className="text-foreground">passkeys</strong> to control your wallet.{' '}
              <span className="text-accent">{browserInfo.name}</span> doesn&apos;t support the secure
              cloud-synced passkeys required.
            </p>

            <div className="p-3 bg-destructive/15 border border-destructive/20 rounded-lg">
              <p className="text-xs text-destructive-foreground/90 text-center leading-relaxed">
                ⚠️ Creating a passkey here could strand it on this device — and for a wallet that means
                permanent loss of access. Use Chrome or Safari.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <a
                href="https://www.google.com/chrome/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-2 p-3 rounded-lg bg-secondary/50 hover:bg-secondary border border-border hover:border-primary/30 transition-all group"
              >
                <Globe className="w-6 h-6 text-primary group-hover:scale-110 transition-transform" />
                <span className="text-xs text-foreground font-medium">Google Chrome</span>
                <span className="text-[10px] text-muted-foreground">Google Password Manager</span>
              </a>
              <div className="flex flex-col items-center gap-2 p-3 rounded-lg bg-secondary/50 border border-border opacity-80">
                <Globe className="w-6 h-6 text-muted-foreground" />
                <span className="text-xs text-foreground font-medium">Safari</span>
                <span className="text-[10px] text-muted-foreground">iCloud Keychain</span>
              </div>
            </div>

            <Button variant="outline" className="w-full" onClick={() => window.location.reload()}>
              I switched — check again
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default BrowserGate;
