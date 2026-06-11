import { useState } from 'react';
import { ArrowDownToLine, Check, Copy, TriangleAlert } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { QRCode } from '@/components/ui/qrcode';

export function DepositDialog({ contractId, assetCode }: { contractId: string; assetCode: string }) {
  const [copied, setCopied] = useState(false);
  const uri = `web+stellar:pay?destination=${contractId}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contractId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" size="lg" className="flex-1">
          <ArrowDownToLine className="w-4 h-4" /> Receive
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-card border-border max-w-sm">
        <DialogHeader>
          <DialogTitle>Receive {assetCode}</DialogTitle>
          <DialogDescription>Send Stellar assets to your smart-wallet address.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4">
          <QRCode value={uri} size={184} />
          <button
            onClick={copy}
            className="w-full flex items-center justify-between gap-2 rounded-lg border border-border bg-secondary/50 px-3 py-2.5 hover:bg-secondary transition-colors"
          >
            <span className="font-mono text-xs text-foreground/90 truncate">{contractId}</span>
            {copied ? <Check className="w-4 h-4 text-success shrink-0" /> : <Copy className="w-4 h-4 text-muted-foreground shrink-0" />}
          </button>

          <div className="flex items-start gap-2 rounded-lg bg-warning/10 border border-warning/20 p-3">
            <TriangleAlert className="w-4 h-4 text-warning mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground">
              Only send assets on the <span className="text-foreground font-medium">Stellar network</span>.
              Funds sent from other chains will be lost.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default DepositDialog;
