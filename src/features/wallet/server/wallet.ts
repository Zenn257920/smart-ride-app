/**
 * Wallet ledger helpers.
 *
 * The wallet_transactions table is the source of truth for balances — there
 * is NO balance column anywhere. Balance = SUM(amount) over rows with
 * status 'completed'. Amounts are signed: money in is positive, money out
 * is negative. The app's 5% commission IS a ledger row now (2026-12-02):
 * type 'app_fee' on the admin account's wallet (see src/features/wallet/server/admin-wallet)
 * — credited when the driver is paid, debited back on cancel / reprice
 * refunds. Cash fares still move no wallet money at all (see the cash
 * section in src/features/wallet/ledger): the fee on a cash fare is waived, not
 * collected.
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { walletTransactions } from "@/db/schema";

export type WalletTxType =
  | "topup"
  | "withdraw"
  | "ride_payment"
  | "ride_earning"
  | "prepayment"
  | "refund"
  | "adjustment"
  | "app_fee";

export type WalletTxStatus = "completed" | "pending" | "failed";

/** Completed-ledger balance for a user (0 when they have no rows). */
export async function getBalance(userId: string): Promise<number> {
  const [row] = await db
    .select({
      total: sql<string>`coalesce(sum(${walletTransactions.amount}), 0)`,
    })
    .from(walletTransactions)
    .where(
      and(
        eq(walletTransactions.userId, userId),
        eq(walletTransactions.status, "completed"),
      ),
    );
  return Number(row?.total ?? 0);
}

/** Sum of a user's PENDING top-ups (money sent, awaiting confirmation). */
export async function getPendingTopups(userId: string): Promise<number> {
  const [row] = await db
    .select({
      total: sql<string>`coalesce(sum(${walletTransactions.amount}), 0)`,
    })
    .from(walletTransactions)
    .where(
      and(
        eq(walletTransactions.userId, userId),
        eq(walletTransactions.type, "topup"),
        eq(walletTransactions.status, "pending"),
      ),
    );
  return Number(row?.total ?? 0);
}

export interface AddTransactionInput {
  userId: string;
  type: WalletTxType;
  /** Signed amount: negative = money out, positive = money in. */
  amount: number;
  description: string;
  referenceId?: string | null;
  status?: WalletTxStatus;
  /** Manual top-up proof (Feature A): transaction ID + optional
   * receipt screenshot. Only top-up rows carry these. */
  transactionId?: string | null;
  proofImageBase64?: string | null;
}

/** Insert a single ledger row and return it. Defaults to 'completed'. */
export async function addTransaction(input: AddTransactionInput) {
  const [row] = await db
    .insert(walletTransactions)
    .values({
      userId: input.userId,
      type: input.type,
      amount: input.amount,
      description: input.description,
      referenceId: input.referenceId ?? null,
      status: input.status ?? "completed",
      transactionId: input.transactionId ?? null,
      proofImageBase64: input.proofImageBase64 ?? null,
    })
    .returning();
  return row;
}
