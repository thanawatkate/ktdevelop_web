import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, isSessionAuthorizedByValue } from "./src/core/security/adminAuth";
import { isSameOriginRequest } from "./src/lib/sameOrigin";

const locales = ["th", "en"];
const defaultLocale = "th";

const intlMiddleware = createMiddleware({
  locales,
  defaultLocale,
  localePrefix: "as-needed",
  localeDetection: false,
});

function isAdminAuthorized(request: NextRequest): boolean {
  return isSessionAuthorizedByValue(request.cookies.get(ADMIN_COOKIE_NAME)?.value?.trim() || null);
}

function isPublicAdminPath(pathname: string): boolean {
  return (
    pathname.includes("/admin/forgot-password") ||
    pathname.includes("/admin/reset-password") ||
    pathname.startsWith("/api/admin/password/") ||
    pathname === "/api/admin/login/2fa"
  );
}

function isMutatingMethod(method: string): boolean {
  return method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (pathname === "/setup" || pathname.startsWith("/api/setup")) {
    return NextResponse.next();
  }

  if (pathname === "/admin/login" || pathname.includes("/admin/login") || pathname.startsWith("/api/admin/login")) {
    return intlMiddleware(request);
  }

  if (isPublicAdminPath(pathname)) {
    return intlMiddleware(request);
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!isAdminAuthorized(request)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/admin/login";
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }
    return intlMiddleware(request);
  }

  if (pathname.startsWith("/api/admin")) {
    if (!isAdminAuthorized(request)) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if (isMutatingMethod(request.method) && !isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }
  }

  const response = intlMiddleware(request);
  const segments = pathname.split("/");
  const locale = locales.includes(segments[1]) ? segments[1] : defaultLocale;
  response.headers.set("x-middleware-request-x-locale", locale);
  response.headers.set("x-locale", locale);

  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto === "https") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  return response;
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/api/admin/:path*",
    "/",
    "/(th|en)/:path*",
    "/((?!_next|_vercel|.*\\..*|api/contact|api/portfolios|api/setup|api/health).*)",
  ],
};
