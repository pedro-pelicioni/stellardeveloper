import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Truncated Stellar address with a copy button. */
export function AddressDisplay({ address, className = '' }: { address: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  const truncated = address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      title="Copy full address"
      className={`inline-flex items-center gap-2 font-mono text-sm text-foreground/90 hover:text-foreground transition-colors ${className}`}
    >
      <span>{truncated}</span>
      {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
    </button>
  );
}

export default AddressDisplay;
