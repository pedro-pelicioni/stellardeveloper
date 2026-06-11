/**
 * usePasskey — passkey transaction signing.
 */
import { passkeyClient } from '@/lib/passkey';

export function usePasskey() {
  const signTransaction = (xdr: string): Promise<string> => passkeyClient.signTransaction(xdr);
  return { signTransaction };
}

export default usePasskey;
