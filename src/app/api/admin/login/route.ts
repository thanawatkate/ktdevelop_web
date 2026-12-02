import { NextResponse } from "next/server";
import {
  applyAdminSessionCookies,
  applyPending2faCookie,
  getAdminSessionSecret,
  sanitizeActor,
} from "../../../../core/security/adminAuth";
import { authenticateDbAdminPassword } from "../../../../core/security/adminUserAuth";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../../../lib/rateLimit";
import { publicErrorMessage } from "../../../../lib/publicError";
import { isSameOriginRequest } from "../../../../lib/sameOrigin";

interface LoginPayload {
  username?: unknown;
  password?: unknown;
  actor?: unknown;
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

    if (!getAdminSessionSecret()) {
      return NextResponse.json(
        { success: false, error: "Server is not configured for admin login." },
        { status: 500 }
      );
    }

    const payload = (await request.json()) as LoginPayload;
    const username = typeof payload.username === "string" ? payload.username.trim() : "";
    const password = typeof payload.password === "string" ? payload.password : "";
    const actor = sanitizeActor(payload.actor || username);

    const user = username && password ? await authenticateDbAdminPassword(username, password) : null;

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid username/password.",
        },
        { status: 401 }
      );
    }

    if (user.totp_enabled) {
      const pending = NextResponse.json({ success: true, requires2fa: true });
      if (!applyPending2faCookie(pending, user.id, actor, request)) {
        return NextResponse.json({ success: false, error: "Server is not configured for admin login." }, { status: 500 });
      }
      return pending;
    }

    const response = NextResponse.json({
      success: true,
      message: "Authenticated",
    });

    if (!applyAdminSessionCookies(response, actor, user.id, Number(user.session_version), request)) {
      return NextResponse.json({ success: false, error: "Server is not configured for admin login." }, { status: 500 });
    }

    return response;
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, "Invalid request payload."),
      },
      { status: 400 }
    );
  }
}
