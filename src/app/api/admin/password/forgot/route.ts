import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { sha256Hex } from "../../../../../core/security/adminTwoFactor";
import { findDbAdminByEmail } from "../../../../../core/security/adminUserAuth";
import { createPasswordReset } from "../../../../../infrastructure/repositories/AdminUserRepository";
import { getBasePath } from "../../../../../lib/basePath";
import { passwordResetMail, sendMail, type MailLocale } from "../../../../../lib/mail";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../../../../lib/rateLimit";
import { isSameOriginRequest } from "../../../../../lib/sameOrigin";

const RESET_TTL_MINUTES = 30;
const GENERIC_BODY = { success: true } as const;

async function processForgot(email: string, locale: MailLocale, ip: string): Promise<void> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (!siteUrl) {
    console.error("[password-reset] NEXT_PUBLIC_SITE_URL is not set; reset email skipped.");
    return;
  }

  const user = await findDbAdminByEmail(email);
  if (!user) {
    return;
  }

  const token = randomBytes(32).toString("base64url");
  await createPasswordReset(user.id, sha256Hex(token), ip, RESET_TTL_MINUTES);

  const link = `${siteUrl}${getBasePath()}/admin/reset-password#token=${token}`;
  const mail = passwordResetMail(locale, link);
  const sent = await sendMail({ to: user.email, subject: mail.subject, text: mail.text });
  if (!sent) {
    console.error("[password-reset] Failed to send reset email (check SMTP_* settings).");
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
  }

  const ip = getClientIp(request);
  if (!checkRateLimit(`pwforgot-ip:${ip}`, RATE_LIMITS.passwordForgotIp)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please try again later." }, { status: 429 });
  }

  let email = "";
  let locale: MailLocale = "th";
  try {
    const body = (await request.json()) as { email?: unknown; locale?: unknown };
    email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 255) : "";
    locale = body.locale === "en" ? "en" : "th";
  } catch {
    return NextResponse.json(GENERIC_BODY);
  }

  if (email && checkRateLimit(`pwforgot-email:${sha256Hex(email)}`, RATE_LIMITS.passwordForgotEmail)) {
    // Not awaited: response time must not reveal whether the account exists.
    void processForgot(email, locale, ip).catch((error) => {
      console.error("[password-reset] Unexpected error:", error instanceof Error ? error.message : "unknown");
    });
  }

  return NextResponse.json(GENERIC_BODY);
}
