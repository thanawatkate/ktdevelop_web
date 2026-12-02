import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, parseAdminSession } from "./adminAuth";
import { findActiveAdminById, type AdminUserRecord } from "../../infrastructure/repositories/AdminUserRepository";

export interface VerifiedAdminSession {
  uid: number;
  actor: string;
  user: AdminUserRecord;
}

/**
 * Server-only. Verifies the session cookie signature AND checks the DB:
 * user must still be active and session_version must match.
 * Do not import from middleware (Edge runtime has no DB).
 */
export async function requireAdminSession(): Promise<VerifiedAdminSession | null> {
  const token = (await cookies()).get(ADMIN_COOKIE_NAME)?.value?.trim() || null;
  const session = parseAdminSession(token);
  if (!session) {
    return null;
  }
  const user = await findActiveAdminById(session.uid);
  if (!user || Number(user.session_version) !== session.sv) {
    return null;
  }
  return { uid: user.id, actor: session.actor, user };
}

/** Returns a 401 response when the session is missing/stale (DB-checked), otherwise null. */
export async function denyUnlessAdminSession(): Promise<NextResponse | null> {
  if (await requireAdminSession()) {
    return null;
  }
  return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
}
