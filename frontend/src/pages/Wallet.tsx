import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Fingerprint, LogOut, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AddressDisplay } from '@/components/ui/AddressDisplay';
import { DepositDialog } from '@/components/wallet/DepositDialog';
import { WithdrawDialog } from '@/components/wallet/WithdrawDialog';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import type { WalletStatus } from '@/types';

const CACHE_KEY = 'passkey_sdk_wallet_status';

export default function Wallet() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [status, setStatus] = useState<WalletStatus | null>(() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? (JSON.parse(raw) as WalletStatus) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(!status);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/wallets/status');
      if (res?.success && res.data?.hasWallet) {
        setStatus(res.data);
        localStorage.setItem(CACHE_KEY, JSON.stringify(res.data));
      }
    } catch {
      /* keep cached value — never flash an empty balance on a transient error */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const assetCode = status?.assetCode || 'USDC';
  const explorerBase = status?.explorer ? status.explorer.replace(/\/(contract|account)\/.*$/, '') : '';

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-accent/15 border border-accent/20">
              <Fingerprint className="w-5 h-5 text-accent" />
            </div>
            <span className="font-semibold tracking-tight text-foreground">Passkey Wallet</span>
          </div>
          <div className="flex items-center gap-3">
            {user && <span className="text-sm text-muted-foreground hidden sm:inline">{user.email}</span>}
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="w-4 h-4" /> Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        <Card className="bg-gradient-to-br from-card/90 to-card/40 border-border p-6 space-y-6 animate-fade-in-up">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Total balance</p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-bold tracking-tight text-foreground">
                  {loading ? '—' : Number(status?.balances?.demo ?? 0).toFixed(2)}
                </span>
                <span className="text-lg text-muted-foreground">{assetCode}</span>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setRefreshing(true);
                load();
              }}
              title="Refresh balances"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-secondary/40 border border-border px-4 py-3">
            <div className="flex items-center gap-2 text-sm">
              <WalletIcon className="w-4 h-4 text-muted-foreground" />
              {status?.contractId ? (
                <AddressDisplay address={status.contractId} />
              ) : (
                <span className="text-muted-foreground">Loading…</span>
              )}
            </div>
            {status?.explorer && (
              <a
                href={status.explorer}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-accent transition-colors"
                title="View on explorer"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg bg-secondary/30 border border-border px-3 py-2">
              <p className="text-muted-foreground text-xs">XLM (gas)</p>
              <p className="text-foreground font-medium">{Number(status?.balances?.xlm ?? 0).toFixed(4)}</p>
            </div>
            <div className="rounded-lg bg-secondary/30 border border-border px-3 py-2">
              <p className="text-muted-foreground text-xs">{assetCode}</p>
              <p className="text-foreground font-medium">{Number(status?.balances?.demo ?? 0).toFixed(2)}</p>
            </div>
          </div>

          {status?.contractId && (
            <div className="flex gap-3 pt-1">
              <DepositDialog contractId={status.contractId} assetCode={assetCode} />
              <WithdrawDialog assetCode={assetCode} explorerBase={explorerBase} onDone={load} />
            </div>
          )}
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          This is a passkey-controlled Stellar smart account. Every transfer is authorized by your
          biometric and its fee is sponsored — no XLM or seed phrase required.
        </p>
      </main>
    </div>
  );
}
