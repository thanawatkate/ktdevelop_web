import { NextResponse } from "next/server";
import { guardAdminSecurityMutation } from "../../../../../core/security/adminSecurityGuard";
import { generateRecoveryCodes, verifyAndConsumeTotp } from "../../../../../core/security/adminTwoFactor";
import { verifyAdminPassword } from "../../../../../core/security/adminUserAuth";
import { replaceRecoveryCodes } from "../../../../../infrastructure/repositories/AdminUserRepository";

export async function POST(request: Request) {
  try {
    const guard = await guardAdminSecurityMutation(request);
    if ("response" in guard) {
      return guard.response;
    }
    const { user } = guard.session;

    if (!user.totp_enabled) {
      return NextResponse.json({ success: false, error: "2FA is not enabled.", code: "not_setup" }, { status: 409 });
    }

    const body = (await request.json()) as { password?: unknown; code?: unknown };
    const password = typeof body.password === "string" ? body.password : "";
    const code = typeof body.code === "string" ? body.code : "";

    if (!(await verifyAdminPassword(user, password))) {
      return NextResponse.json({ success: false, error: "Incorrect password.", code: "invalid_password" }, { status: 403 });
    }
    if (!(await verifyAndConsumeTotp(user, code))) {
      return NextResponse.json({ success: false, error: "Invalid code.", code: "invalid_code" }, { status: 400 });
    }

    const { plain, hashes } = generateRecoveryCodes();
    await replaceRecoveryCodes(user.id, hashes);
    return NextResponse.json({ success: true, recoveryCodes: plain });
  } catch {
    return NextResponse.json({ success: false, error: "Unable to regenerate recovery codes." }, { status: 400 });
  }
}
