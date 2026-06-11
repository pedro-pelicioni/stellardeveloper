export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}

export interface WalletStatus {
  hasWallet: boolean;
  contractId?: string;
  explorer?: string;
  assetCode?: string | null;
  balances?: { xlm: string; demo: string };
}

export type { StoredUser } from '@/utils/authStorage';
