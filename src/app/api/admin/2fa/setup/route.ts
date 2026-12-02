import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { guardAdminSecurityMutation } from "../../../../../core/security/adminSecurityGuard";
import { verifyAdminPassword } from "../../../../../core/security/adminUserAuth";
import { encryptSecret } from "../../../../../core/security/secretBox";
import { buildOtpauthUri, generateTotpSecret } from "../../../../../core/security/totp";
import { setPendingTotpSecret } from "../../../../../infrastructure/repositories/AdminUserRepository";

export async function POST(request: Request) {
  try {
    const guard = await guardAdminSecurityMutation(request);
    if ("response" in guard) {
      return guard.response;
    }
    const { user } = guard.session;

    const body = (await request.json()) as { password?: unknown };
    const password = typeof body.password === "string" ? body.password : "";
    if (!(await verifyAdminPassword(user, password))) {
      return NextResponse.json({ success: false, error: "Incorrect password.", code: "invalid_password" }, { status: 403 });
    }

    if (user.totp_enabled) {
      return NextResponse.json(
        { success: false, error: "Two-factor authentication is already enabled.", code: "already_enabled" },
        { status: 409 }
      );
    }

    const secret = generateTotpSecret();
    await setPendingTotpSecret(user.id, encryptSecret(secret));

    const otpauthUri = buildOtpauthUri(secret, user.email, "KT Develop");
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, { margin: 1, width: 220 });

    return NextResponse.json({ success: true, otpauthUri, secret, qrDataUrl });
  } catch {
    return NextResponse.json({ success: false, error: "Unable to start 2FA setup." }, { status: 400 });
  }
}
