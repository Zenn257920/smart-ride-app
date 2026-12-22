export interface WalletTx {
  id: string;
  type?: string;
  amount?: number;
  description?: string;
  status?: string;
  createdAt?: string;
  created_at?: string;
  referenceId?: string;
  [key: string]: unknown;
}
