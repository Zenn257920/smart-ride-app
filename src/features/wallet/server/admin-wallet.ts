/**
 * The admin wallet — where the app's 5% fee actually lives (2026-12-02).
 *
 * Before this, the fee was only a number stored on the booking
 * (bookings.app_fee): no ledger row ever owned it, so the app's take
 * existed on paper only. Now every e-wallet driver payment is matched
 * by an 'app_fee' ledger row on the admin account's wallet, credited
 * at the same moment the driver is credited (book time for a direct
 * booking, accept time for a ride request) and debited back whenever
 * the fee is refunded to a passenger (cancel, fair-split reprice).
 *
 * The admin account is a normal user row (is_admin, created by
 * scripts/create-admin.ts), so its wallet works like any other user's:
 * balance = SUM(amount) over completed 'app_fee' rows. Cash fares move
 * no wallet money at all, so no fee is ever credited for them (the fee
 * on a cash fare is waived — see the cash section in src/features/wallet/ledger).
 *
 * If no admin account exists yet (fresh database before the admin is
 * created), getAdminUserId returns null and the callers SKIP the fee
 * credit — a booking must never fail because the admin is missing.
 * The fee then stays implicit for that booking, exactly as before.
 */
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { user, walletTransactions } from "@/db/schema";
import { addTransaction } from "./wallet";

/** The admin account's user id (earliest-created admin), or null. */
export async function getAdminUserId(): Promise<string | null> {
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.is_admin, true))
    .orderBy(asc(user.createdAt))
    .limit(1);
  return row?.id ?? null;
}

/** Credit the admin wallet with one booking's app fee (> 0 only). */
export async function creditAdminFee(
  adminId: string,
  amount: number,
  description: string,
  referenceId?: string | null,
) {
  if (amount <= 0) return null;
  return addTransaction({
    userId: adminId,
    type: "app_fee",
    amount,
    description,
    referenceId: referenceId ?? null,
  });
}

/** Debit the admin wallet when a fee is refunded to a passenger. */
export async function debitAdminFee(
  adminId: string,
  amount: number,
  description: string,
  referenceId?: string | null,
) {
  if (amount <= 0) return null;
  return addTransaction({
    userId: adminId,
    type: "app_fee",
    amount: -amount,
    description,
    referenceId: referenceId ?? null,
  });
}

export interface AdminFeeSummary {
  /** Current fee balance on the admin wallet (collected - refunded). */
  balance: number;
  /** Total fees ever credited. */
  collected: number;
  /** Total fees ever refunded back (positive number). */
  refunded: number;
  /** Number of fee ledger rows. */
  count: number;
}

/** Fee totals for the admin wallet, from completed 'app_fee' rows. */
export async function getAdminFeeSummary(
  adminId: string,
): Promise<AdminFeeSummary> {
  const [row] = await db
    .select({
      balance: sql<string>`coalesce(sum(${walletTransactions.amount}), 0)`,
      collected: sql<string>`coalesce(sum(case when ${walletTransactions.amount} > 0 then ${walletTransactions.amount} else 0 end), 0)`,
      refunded: sql<string>`coalesce(sum(case when ${walletTransactions.amount} < 0 then -${walletTransactions.amount} else 0 end), 0)`,
      count: sql<string>`count(*)`,
    })
    .from(walletTransactions)
    .where(
      sql`${walletTransactions.userId} = ${adminId} AND ${walletTransactions.type} = 'app_fee' AND ${walletTransactions.status} = 'completed'`,
    );
  return {
    balance: Number(row?.balance ?? 0),
    collected: Number(row?.collected ?? 0),
    refunded: Number(row?.refunded ?? 0),
    count: Number(row?.count ?? 0),
  };
}

export interface AdminFeeRow {
  id: string;
  amount: number;
  description: string;
  referenceId: string | null;
  status: string;
  createdAt: Date;
}

/** Most recent 'app_fee' rows on the admin wallet, newest first. */
export async function getAdminFeeTransactions(
  adminId: string,
  limit = 20,
): Promise<AdminFeeRow[]> {
  return db
    .select({
      id: walletTransactions.id,
      amount: walletTransactions.amount,
      description: walletTransactions.description,
      referenceId: walletTransactions.referenceId,
      status: walletTransactions.status,
      createdAt: walletTransactions.createdAt,
    })
    .from(walletTransactions)
    .where(
      sql`${walletTransactions.userId} = ${adminId} AND ${walletTransactions.type} = 'app_fee'`,
    )
    .orderBy(desc(walletTransactions.createdAt))
    .limit(limit);
}
