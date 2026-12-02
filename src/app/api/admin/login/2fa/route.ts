import { NextResponse } from "next/server";
import {
  ADMIN_2FA_PENDING_COOKIE_NAME,
  applyAdminSessionCookies,
  clearPending2faCookie,
  parsePending2faValue,
} from "../../../../../core/security/adminAuth";
import { verifyAndConsumeRecoveryCode, verifyAndConsumeTotp } from "../../../../../core/security/adminTwoFactor";
import { findActiveAdminById } from "../../../../../infrastructure/repositories/AdminUserRepository";
import { clearRateLimit, getClientIp, isRateLimited, RATE_LIMITS, recordRateLimitHit } from "../../../../../lib/rateLimit";
import { isSameOriginRequest } from "../../../../../lib/sameOrigin";

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const p = part.trim();
    if (p.startsWith(`${name}=`)) return decodeURIComponent(p.slice(name.length + 1)).trim();
  }
  return null;
}

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }

    const pending = parsePending2faValue(readCookie(request.headers.get("cookie"), ADMIN_2FA_PENDING_COOKIE_NAME));
    if (!pending) {
      return NextResponse.json(
        { success: false, error: "Verification expired. Please sign in again.", code: "pending_expired" },
        { status: 401 }
      );
    }

    const clientIp = getClientIp(request);
    const ipKey = `2fa-ip:${clientIp}`;
    const uidKey = `2fa-uid:${pending.uid}`;
    // Only failed attempts count toward the budget.
    if (isRateLimited(ipKey, RATE_LIMITS.adminTwoFactor) || isRateLimited(uidKey, RATE_LIMITS.adminTwoFactor)) {
      return NextResponse.json(
        { success: false, error: "Too many attempts. Please try again later.", code: "rate_limited" },
        { status: 429 }
      );
    }

    const body = (await request.json()) as { code?: unknown; recoveryCode?: unknown };
    const code = typeof body.code === "string" ? body.code : "";
    const recoveryCode = typeof body.recoveryCode === "string" ? body.recoveryCode : "";

    const fail = () => {
      recordRateLimitHit(ipKey);
      recordRateLimitHit(uidKey);
      return NextResponse.json({ success: false, error: "Invalid code.", code: "invalid_code" }, { status: 401 });
    };

    const user = await findActiveAdminById(pending.uid);
    if (!user || !user.totp_enabled) {
      return fail();
    }

    let ok = false;
    if (recoveryCode) {
      ok = await verifyAndConsumeRecoveryCode(user, recoveryCode);
    } else if (code) {
      ok = await verifyAndConsumeTotp(user, code);
    }
    if (!ok) {
      return fail();
    }
    clearRateLimit(uidKey);

    const response = NextResponse.json({ success: true, message: "Authenticated" });
    if (!applyAdminSessionCookies(response, pending.actor, user.id, Number(user.session_version), request)) {
      return NextResponse.json({ success: false, error: "Server is not configured for admin login." }, { status: 500 });
    }
    clearPending2faCookie(response, request);
    return response;
  } catch {
    return NextResponse.json({ success: false, error: "Unable to verify the code." }, { status: 400 });
  }
}
