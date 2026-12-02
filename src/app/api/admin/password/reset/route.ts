import { NextResponse } from "next/server";
import { sha256Hex } from "../../../../../core/security/adminTwoFactor";
import { checkPasswordPolicy } from "../../../../../core/security/passwordPolicy";
import { hashPassword } from "../../../../../core/security/adminUserAuth";
import {
  findUserByValidResetToken,
  resetPasswordWithToken,
} from "../../../../../infrastructure/repositories/AdminUserRepository";
import { passwordChangedMail, sendMail, type MailLocale } from "../../../../../lib/mail";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../../../../lib/rateLimit";
import { isSameOriginRequest } from "../../../../../lib/sameOrigin";

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }

    if (!checkRateLimit(`pwreset-ip:${getClientIp(request)}`, RATE_LIMITS.passwordReset)) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Please try again later.", code: "rate_limited" },
        { status: 429 }
      );
    }

    const body = (await request.json()) as { token?: unknown; password?: unknown; locale?: unknown };
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const locale: MailLocale = body.locale === "en" ? "en" : "th";

    if (!token || token.length > 200) {
      return NextResponse.json({ success: false, error: "Invalid or expired link.", code: "invalid_token" }, { status: 400 });
    }

    const tokenHash = sha256Hex(token);
    const tokenUser = await findUserByValidResetToken(tokenHash);
    if (!tokenUser) {
      return NextResponse.json({ success: false, error: "Invalid or expired link.", code: "invalid_token" }, { status: 400 });
    }

    const policyError = checkPasswordPolicy(password, { username: tokenUser.username, email: tokenUser.email });
    if (policyError) {
      return NextResponse.json(
        { success: false, error: "Password does not meet the requirements.", code: `password_${policyError}` },
        { status: 400 }
      );
    }

    const updated = await resetPasswordWithToken(tokenHash, await hashPassword(password));
    if (!updated) {
      return NextResponse.json({ success: false, error: "Invalid or expired link.", code: "invalid_token" }, { status: 400 });
    }

    const mail = passwordChangedMail(locale);
    void sendMail({ to: updated.email, subject: mail.subject, text: mail.text }).catch(() => undefined);

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request payload." }, { status: 400 });
  }
}
