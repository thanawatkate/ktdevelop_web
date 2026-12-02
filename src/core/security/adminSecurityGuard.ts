import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../lib/rateLimit";
import { isSameOriginRequest } from "../../lib/sameOrigin";
import { requireAdminSession, type VerifiedAdminSession } from "./adminSession";

/** Common checks for 2FA / password-change mutations: same-origin, DB-verified session, rate limit. */
export async function guardAdminSecurityMutation(
  request: Request
): Promise<{ session: VerifiedAdminSession } | { response: NextResponse }> {
  if (!isSameOriginRequest(request)) {
    return { response: NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 }) };
  }

  const session = await requireAdminSession();
  if (!session) {
    return { response: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
  }

  if (
    !checkRateLimit(`sec-uid:${session.uid}`, RATE_LIMITS.adminSecurity) ||
    !checkRateLimit(`sec-ip:${getClientIp(request)}`, RATE_LIMITS.adminSecurity)
  ) {
    return {
      response: NextResponse.json(
        { success: false, error: "Too many attempts. Please try again later.", code: "rate_limited" },
        { status: 429 }
      ),
    };
  }

  return { session };
}
