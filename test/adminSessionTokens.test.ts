import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { createHmac } from "node:crypto";
import {
  createAdminSessionValue,
  createPending2faValue,
  parseAdminSession,
  parsePending2faValue,
} from "../src/core/security/adminAuth";

const SECRET = "production-session-secret";

describe("admin session vs pending-2FA tokens", () => {
  beforeEach(() => vi.stubEnv("ADMIN_SESSION_SECRET", SECRET));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("session carries uid and sv", () => {
    const s = parseAdminSession(createAdminSessionValue("ed", 9, 4));
    expect(s).toMatchObject({ actor: "ed", uid: 9, sv: 4 });
  });

  it("pending cookie is not accepted as a session, and vice versa", () => {
    const pending = createPending2faValue(5, "ed")!;
    const session = createAdminSessionValue("ed", 5, 1)!;
    expect(parseAdminSession(pending)).toBeNull();
    expect(parsePending2faValue(session)).toBeNull();
    expect(parsePending2faValue(pending)).toEqual({ uid: 5, actor: "ed" });
  });

  it("rejects tampered and expired tokens", () => {
    const pending = createPending2faValue(5, "ed")!;
    expect(parsePending2faValue(`${pending}x`)).toBeNull();
    const session = createAdminSessionValue("ed", 5, 1)!;
    expect(parseAdminSession(`${session}x`)).toBeNull();

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const p = createPending2faValue(5, "ed");
    const s = createAdminSessionValue("ed", 5, 1);
    vi.setSystemTime(new Date("2026-01-01T00:06:00Z"));
    expect(parsePending2faValue(p)).toBeNull();
    expect(parseAdminSession(s)).not.toBeNull();
    vi.setSystemTime(new Date("2026-01-01T08:01:00Z"));
    expect(parseAdminSession(s)).toBeNull();
  });

  it("rejects a legacy session cookie without uid/sv even if correctly signed", () => {
    const payload = `${Buffer.from("ed").toString("base64url")}.${Date.now() + 100000}`;
    const sig = createHmac("sha256", SECRET).update(payload).digest("base64url");
    expect(parseAdminSession(`${payload}.${sig}`)).toBeNull();
  });

  it("rejects tokens when the secret is missing or changed", () => {
    const session = createAdminSessionValue("ed", 5, 1)!;
    vi.stubEnv("ADMIN_SESSION_SECRET", "another-long-secret-value");
    expect(parseAdminSession(session)).toBeNull();
    vi.stubEnv("ADMIN_SESSION_SECRET", "");
    expect(createPending2faValue(5, "ed")).toBeNull();
  });
});
