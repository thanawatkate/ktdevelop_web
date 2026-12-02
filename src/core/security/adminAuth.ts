import { createHmac, timingSafeEqual } from "crypto";
import type { NextResponse } from "next/server";
import { getBasePath } from "../../lib/basePath";

export const ADMIN_COOKIE_NAME = "admin_session";
export const ADMIN_ACTOR_COOKIE_NAME = "admin_actor";
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8;
export const ADMIN_SESSION_SECRET_MIN_LENGTH = 16;

function timingSafeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return timingSafeEqual(aBuf, bBuf);
}

export function getAdminSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim() || null;
  if (!secret || secret.length < ADMIN_SESSION_SECRET_MIN_LENGTH) {
    return null;
  }
  return secret;
}

export function getConfiguredAdminUsername(): string | null {
  return process.env.ADMIN_USERNAME?.trim() || null;
}

export function getConfiguredAdminPassword(): string | null {
  return process.env.ADMIN_PASSWORD?.trim() || null;
}

export function getAllowedGoogleEmails(): string[] {
  const raw = process.env.ADMIN_GOOGLE_EMAILS?.trim() || "";
  if (!raw) {
    return [];
  }

  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function sanitizeActor(value: unknown): string {
  if (typeof value !== "string") {
    return "admin";
  }

  const actor = value.trim().replace(/\s+/g, " ").slice(0, 80);
  return actor || "admin";
}

export function shouldUseSecureCookies(request?: Request): boolean {
  const override = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (override === "true") {
    return true;
  }
  if (override === "false") {
    return false;
  }
  const proto = request?.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto === "https") {
    return true;
  }
  if (proto === "http") {
    return false;
  }
  return process.env.NODE_ENV === "production";
}

export function createAdminSessionValue(actor: string, uid: number, sessionVersion: number): string | null {
  const secret = getAdminSessionSecret();
  if (!secret) {
    return null;
  }
  const safeActor = sanitizeActor(actor);
  const exp = Date.now() + ADMIN_SESSION_MAX_AGE * 1000;
  const payload = `${Buffer.from(safeActor, "utf8").toString("base64url")}.${uid}.${sessionVersion}.${exp}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export interface ParsedAdminSession {
  actor: string;
  exp: number;
  uid: number;
  sv: number;
}

export function parseAdminSession(token: string | null): ParsedAdminSession | null {
  const secret = getAdminSessionSecret();
  if (!secret || !token) {
    return null;
  }

  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) {
    return null;
  }

  const payload = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!timingSafeStringEqual(signature, expected)) {
    return null;
  }

  const parts = payload.split(".");
  if (parts.length !== 4) {
    return null;
  }

  const uid = Number(parts[1]);
  const sv = Number(parts[2]);
  const exp = Number(parts[3]);
  if (!Number.isInteger(uid) || uid <= 0 || !Number.isInteger(sv) || sv < 0) {
    return null;
  }
  if (!Number.isFinite(exp) || exp < Date.now()) {
    return null;
  }

  try {
    const actor = Buffer.from(parts[0], "base64url").toString("utf8");
    return { actor: sanitizeActor(actor), exp, uid, sv };
  } catch {
    return null;
  }
}

export function isSessionAuthorizedByValue(provided: string | null): boolean {
  if (!provided) {
    return false;
  }
  return parseAdminSession(provided) !== null;
}

export const ADMIN_2FA_PENDING_COOKIE_NAME = "admin_2fa_pending";
export const ADMIN_2FA_PENDING_MAX_AGE = 60 * 5;
const PENDING_PURPOSE = "admin-2fa-pending:v1:";

function signPending(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(`${PENDING_PURPOSE}${payload}`).digest("base64url");
}

/** Short-lived token proving the password step passed; never valid as a session. */
export function createPending2faValue(uid: number, actor: string): string | null {
  const secret = getAdminSessionSecret();
  if (!secret) {
    return null;
  }
  const exp = Date.now() + ADMIN_2FA_PENDING_MAX_AGE * 1000;
  const payload = `${uid}.${Buffer.from(sanitizeActor(actor), "utf8").toString("base64url")}.${exp}`;
  return `${payload}.${signPending(payload, secret)}`;
}

export function parsePending2faValue(token: string | null | undefined): { uid: number; actor: string } | null {
  const secret = getAdminSessionSecret();
  if (!secret || !token) {
    return null;
  }
  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) {
    return null;
  }
  const payload = token.slice(0, lastDot);
  if (!timingSafeStringEqual(token.slice(lastDot + 1), signPending(payload, secret))) {
    return null;
  }
  const parts = payload.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const uid = Number(parts[0]);
  const exp = Number(parts[2]);
  if (!Number.isInteger(uid) || uid <= 0 || !Number.isFinite(exp) || exp < Date.now()) {
    return null;
  }
  return { uid, actor: sanitizeActor(Buffer.from(parts[1], "base64url").toString("utf8")) };
}

export function applyPending2faCookie(response: NextResponse, uid: number, actor: string, request?: Request): boolean {
  const token = createPending2faValue(uid, actor);
  if (!token) {
    return false;
  }
  response.cookies.set({
    name: ADMIN_2FA_PENDING_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "strict",
    secure: shouldUseSecureCookies(request),
    path: getBasePath() || "/",
    maxAge: ADMIN_2FA_PENDING_MAX_AGE,
  });
  return true;
}

export function clearPending2faCookie(response: NextResponse, request?: Request): void {
  response.cookies.set({
    name: ADMIN_2FA_PENDING_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "strict",
    secure: shouldUseSecureCookies(request),
    path: getBasePath() || "/",
    maxAge: 0,
  });
}

export function applyAdminSessionCookies(
  response: NextResponse,
  actor: string,
  uid: number,
  sessionVersion: number,
  request?: Request
): boolean {
  const token = createAdminSessionValue(actor, uid, sessionVersion);
  if (!token) {
    return false;
  }

  const secure = shouldUseSecureCookies(request);
  const base = {
    httpOnly: true as const,
    sameSite: "strict" as const,
    secure,
    path: getBasePath() || "/",
    maxAge: ADMIN_SESSION_MAX_AGE,
  };

  response.cookies.set({ name: ADMIN_COOKIE_NAME, value: token, ...base });
  response.cookies.set({ name: ADMIN_ACTOR_COOKIE_NAME, value: sanitizeActor(actor), ...base });
  return true;
}

export function clearAdminSessionCookies(response: NextResponse, request?: Request): void {
  const secure = shouldUseSecureCookies(request);
  const base = {
    httpOnly: true as const,
    sameSite: "strict" as const,
    secure,
    path: getBasePath() || "/",
    maxAge: 0,
  };
  response.cookies.set({ name: ADMIN_COOKIE_NAME, value: "", ...base });
  response.cookies.set({ name: ADMIN_ACTOR_COOKIE_NAME, value: "", ...base });
}

export function validatePasswordLogin(username: string, password: string): boolean {
  const configuredUsername = getConfiguredAdminUsername();
  const configuredPassword = getConfiguredAdminPassword();
  if (!configuredUsername || !configuredPassword) {
    return false;
  }
  return timingSafeStringEqual(username, configuredUsername) && timingSafeStringEqual(password, configuredPassword);
}
