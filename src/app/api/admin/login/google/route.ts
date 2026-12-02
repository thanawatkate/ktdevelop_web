import { NextResponse } from "next/server";
import {
  applyAdminSessionCookies,
  applyPending2faCookie,
  getAdminSessionSecret,
  getAllowedGoogleEmails,
} from "../../../../../core/security/adminAuth";
import { findDbAdminByEmail } from "../../../../../core/security/adminUserAuth";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../../../../lib/rateLimit";
import { isSameOriginRequest } from "../../../../../lib/sameOrigin";

interface GoogleLoginPayload {
  credential?: unknown;
}

interface GoogleTokenInfo {
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  aud?: string;
}

function isEmailVerified(value: string | boolean | undefined): boolean {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    return value.toLowerCase() === "true";
  }
  return false;
}

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }

    const clientIp = getClientIp(request);
    if (!checkRateLimit(`login:${clientIp}`, RATE_LIMITS.adminLogin)) {
      return NextResponse.json(
        { success: false, error: "Too many login attempts. Please try again later." },
        { status: 429 }
      );
    }

    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";
    if (!clientId) {
      return NextResponse.json(
        { success: false, error: "Google login is not configured." },
        { status: 500 }
      );
    }

    if (!getAdminSessionSecret()) {
      return NextResponse.json(
        { success: false, error: "Server is not configured for admin login." },
        { status: 500 }
      );
    }

    const body = (await request.json()) as GoogleLoginPayload;
    const credential = typeof body.credential === "string" ? body.credential.trim() : "";

    if (!credential) {
      return NextResponse.json(
        { success: false, error: "Google credential is required." },
        { status: 400 }
      );
    }

    const verifyUrl = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`;
    const verifyResponse = await fetch(verifyUrl, { method: "GET", cache: "no-store" });
    if (!verifyResponse.ok) {
      return NextResponse.json({ success: false, error: "Invalid Google token." }, { status: 401 });
    }

    const tokenInfo = (await verifyResponse.json()) as GoogleTokenInfo;
    if (!tokenInfo.aud || tokenInfo.aud !== clientId) {
      return NextResponse.json({ success: false, error: "Google client mismatch." }, { status: 401 });
    }

    const email = (tokenInfo.email || "").trim().toLowerCase();
    if (!email || !isEmailVerified(tokenInfo.email_verified)) {
      return NextResponse.json({ success: false, error: "Google email is not verified." }, { status: 401 });
    }

    const allowedEmails = getAllowedGoogleEmails();
    if (allowedEmails.length > 0 && !allowedEmails.includes(email)) {
      return NextResponse.json({ success: false, error: "This Google account is not allowed." }, { status: 403 });
    }

    const dbUser = await findDbAdminByEmail(email);
    if (!dbUser) {
      return NextResponse.json({ success: false, error: "This Google account is not registered as admin." }, { status: 403 });
    }

    const actor = (tokenInfo.name || email).trim().slice(0, 80) || "admin";

    if (dbUser.totp_enabled) {
      const pending = NextResponse.json({ success: true, requires2fa: true });
      if (!applyPending2faCookie(pending, dbUser.id, actor, request)) {
        return NextResponse.json({ success: false, error: "Server is not configured for admin login." }, { status: 500 });
      }
      return pending;
    }

    const response = NextResponse.json({ success: true, message: "Authenticated", actor });

    if (!applyAdminSessionCookies(response, actor, dbUser.id, Number(dbUser.session_version), request)) {
      return NextResponse.json({ success: false, error: "Server is not configured for admin login." }, { status: 500 });
    }

    return response;
  } catch {
    return NextResponse.json({ success: false, error: "Unable to process Google login." }, { status: 400 });
  }
}
