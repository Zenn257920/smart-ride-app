/**
 * GET /api/admin/fees — admin only. The app-fee wallet: current balance
 * on the admin account plus collected / refunded totals and the most
 * recent 'app_fee' ledger rows. Read-only view — it never moves money.
 * When no admin account exists yet, the totals are all zero.
 */
import { NextResponse } from "next/server";
import { getSessionUser, jsonError, requireAdmin } from "@/server/api-helpers";
import {
  getAdminFeeSummary,
  getAdminFeeTransactions,
  getAdminUserId,
} from "@/features/wallet/server/admin-wallet";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return jsonError("Unauthorized", 401);
  if (!(await requireAdmin(sessionUser.id))) {
    return jsonError("Admin only", 403);
  }

  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({
      balance: 0,
      collected: 0,
      refunded: 0,
      count: 0,
      transactions: [],
    });
  }

  const summary = await getAdminFeeSummary(adminId);
  const transactions = await getAdminFeeTransactions(adminId, 20);
  return NextResponse.json({ ...summary, transactions });
}
