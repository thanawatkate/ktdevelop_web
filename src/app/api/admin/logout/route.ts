import { NextResponse } from "next/server";
import { clearAdminSessionCookies } from "../../../../core/security/adminAuth";
import { isSameOriginRequest } from "../../../../lib/sameOrigin";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
  }
  const response = NextResponse.json({ success: true });
  clearAdminSessionCookies(response, request);
  return response;
}
