export interface Topup {
  id: string;
  userId: string;
  amount: number;
  description: string;
  status: string;
  createdAt?: string;
  userName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  // Feature A: the admin checks these against the real transfer
  // before confirming.
  transactionId?: string | null;
  proofImageBase64?: string | null;
}

export interface DriverRow {
  id: string;
  userId: string;
  carModel?: string | null;
  carPlate?: string | null;
  verified: boolean;
  userName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
}

export interface LedgerRow {
  id: string;
  userId: string;
  type: string;
  amount: number;
  description: string;
  status: string;
  createdAt?: string;
  userName?: string | null;
  userEmail?: string | null;
}

export interface FeeSummary {
  balance: number;
  collected: number;
  refunded: number;
  count: number;
  transactions: Array<{
    id: string;
    amount: number;
    description: string;
    referenceId: string | null;
    status: string;
    createdAt: string;
  }>;
}
