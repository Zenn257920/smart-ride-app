/**
 * POST /api/push/token — register (upsert) this browser's FCM token
 * for the signed-in user. DELETE /api/push/token — remove one token
 * (unsubscribe this browser). Signed-in user only.
 *
 * The push_tokens table must exist in the DB (drizzle-kit push) before
 * this works; until then the route 500s and the client shows the
 * enable error state. In-app notifications are unaffected.
 */
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pushTokens } from "@/db/schema";
import { getSessionUser, jsonError, readJsonBody } from "@/server/api-helpers";

function readToken(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const token = (body as Record<string, unknown>).token;
  return typeof token === "string" && token.length >= 10 ? token : null;
}

export async function POST(request: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return jsonError("Unauthorized", 401);
  const token = readToken(await readJsonBody(request));
  if (!token) return jsonError("Invalid token", 400);
  // Same token, new user (shared device, re-login): move it to the
  // latest user instead of failing on the unique token constraint.
  await db
    .insert(pushTokens)
    .values({ userId: sessionUser.id, token })
    .onConflictDoUpdate({
      target: pushTokens.token,
      set: { userId: sessionUser.id, updatedAt: new Date() },
    });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return jsonError("Unauthorized", 401);
  const token = readToken(await readJsonBody(request));
  if (!token) return jsonError("Invalid token", 400);
  await db
    .delete(pushTokens)
    .where(
      and(
        eq(pushTokens.userId, sessionUser.id),
        eq(pushTokens.token, token),
      ),
    );
  return NextResponse.json({ ok: true });
}
