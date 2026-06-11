import { useState } from 'react';
import { ArrowUpFromLine, CheckCircle2, ExternalLink, Fingerprint, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { usePasskey } from '@/hooks/usePasskey';

type Phase = 'form' | 'processing' | 'success';

export function WithdrawDialog({
  assetCode,
  explorerBase,
  onDone,
}: {
  assetCode: string;
  explorerBase: string; // e.g. https://stellar.expert/explorer/testnet
  onDone?: () => void;
}) {
  const { signTransaction } = usePasskey();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('form');
  const [destination, setDestination] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [txHash, setTxHash] = useState('');

  function reset() {
    setPhase('form');
    setDestination('');
    setAmount('');
    setError('');
    setTxHash('');
  }

  async function submit() {
    setError('');
    if (!/^[GC][A-Z0-9]{55}$/.test(destination.trim())) {
      setError('Enter a valid Stellar address (G…) or contract (C…).');
      return;
    }
    if (!(parseFloat(amount) > 0)) {
      setError('Enter an amount greater than zero.');
      return;
    }
    setPhase('processing');
    try {
      // 1. Backend builds the unsigned SAC transfer.
      const proposed = await api.post('/wallets/withdraw/propose', {
        destination: destination.trim(),
        amount,
      });
      // 2. Sign the auth entry with the passkey (biometric prompt).
      const signedXdr = await signTransaction(proposed.data.xdr);
      // 3. Backend fee-sponsors + submits.
      const result = await api.post('/wallets/withdraw/submit', { xdr: signedXdr });
      setTxHash(result.data.hash);
      setPhase('success');
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdrawal failed');
      setPhase('form');
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="lg" className="flex-1">
          <ArrowUpFromLine className="w-4 h-4" /> Send
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-card border-border max-w-sm">
        <DialogHeader>
          <DialogTitle>Send {assetCode}</DialogTitle>
          <DialogDescription>Sign with your passkey — the network fee is sponsored for you.</DialogDescription>
        </DialogHeader>

        {phase === 'success' ? (
          <div className="flex flex-col items-center gap-4 py-2">
            <CheckCircle2 className="w-12 h-12 text-success" />
            <p className="text-sm text-muted-foreground text-center">Your transfer was submitted.</p>
            <a
              href={`${explorerBase}/tx/${txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline"
            >
              View on explorer <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <Button variant="secondary" className="w-full" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dest">Destination address</Label>
              <Input
                id="dest"
                placeholder="G… or C…"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                disabled={phase === 'processing'}
                className="font-mono"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="amt">Amount ({assetCode})</Label>
              <Input
                id="amt"
                type="number"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={phase === 'processing'}
              />
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <Button variant="accent" size="lg" className="w-full" disabled={phase === 'processing'} onClick={submit}>
              {phase === 'processing' ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Confirm with passkey…</>
              ) : (
                <><Fingerprint className="w-4 h-4" /> Sign &amp; send</>
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default WithdrawDialog;
