import { NextResponse } from "next/server";
import { applyAdminSessionCookies } from "../../../../../core/security/adminAuth";
import { generateRecoveryCodes } from "../../../../../core/security/adminTwoFactor";
import { guardAdminSecurityMutation } from "../../../../../core/security/adminSecurityGuard";
import { decryptSecret } from "../../../../../core/security/secretBox";
import { verifyTotp } from "../../../../../core/security/totp";
import { enableTotp } from "../../../../../infrastructure/repositories/AdminUserRepository";

export async function POST(request: Request) {
  try {
    const guard = await guardAdminSecurityMutation(request);
    if ("response" in guard) {
      return guard.response;
    }
    const { user } = guard.session;

    if (user.totp_enabled) {
      return NextResponse.json(
        { success: false, error: "Two-factor authentication is already enabled.", code: "already_enabled" },
        { status: 409 }
      );
    }
    if (!user.totp_secret_enc) {
      return NextResponse.json({ success: false, error: "Start setup first.", code: "not_setup" }, { status: 409 });
    }

    const body = (await request.json()) as { code?: unknown };
    const code = typeof body.code === "string" ? body.code : "";
    const step = verifyTotp(decryptSecret(user.totp_secret_enc), code);
    if (step === null) {
      return NextResponse.json({ success: false, error: "Invalid code.", code: "invalid_code" }, { status: 400 });
    }

    const { plain, hashes } = generateRecoveryCodes();
    const newVersion = await enableTotp(user.id, step, hashes);
    if (newVersion === null) {
      return NextResponse.json(
        { success: false, error: "Two-factor authentication is already enabled.", code: "already_enabled" },
        { status: 409 }
      );
    }

    // Keep this browser signed in with the bumped session version; older sessions are evicted.
    const response = NextResponse.json({ success: true, recoveryCodes: plain });
    if (!applyAdminSessionCookies(response, guard.session.actor, user.id, newVersion, request)) {
      return NextResponse.json({ success: false, error: "Server is not configured for admin login." }, { status: 500 });
    }
    return response;
  } catch {
    return NextResponse.json({ success: false, error: "Unable to enable 2FA." }, { status: 400 });
  }
}
