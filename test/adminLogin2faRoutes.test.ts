// @vitest-environment node
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import bcrypt from "bcryptjs";

const repo = vi.hoisted(() => ({
  findActiveAdminByLogin: vi.fn(),
  findActiveAdminById: vi.fn(),
  findActiveAdminByEmail: vi.fn(),
  advanceTotpStep: vi.fn(),
  consumeRecoveryCode: vi.fn(),
}));
vi.mock("../src/infrastructure/repositories/AdminUserRepository", () => repo);

import { POST as login } from "../src/app/api/admin/login/route";
import { POST as login2fa } from "../src/app/api/admin/login/2fa/route";
import {
  ADMIN_2FA_PENDING_COOKIE_NAME,
  ADMIN_COOKIE_NAME,
  createAdminSessionValue,
  createPending2faValue,
  parseAdminSession,
} from "../src/core/security/adminAuth";
import { sha256Hex } from "../src/core/security/adminTwoFactor";
import { encryptSecret } from "../src/core/security/secretBox";
import { base32Encode, currentTotpStep, generateTotpCode } from "../src/core/security/totp";

const SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));
let ipCounter = 0;
const nextIp = () => `10.4.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

function post(path: string, body: unknown, opts: { cookie?: string; ip?: string; origin?: string } = {}) {
  const headers: Record<string, string> = {
    host: "site.test",
    origin: opts.origin ?? "http://site.test",
    "content-type": "application/json",
    "x-real-ip": opts.ip ?? nextIp(),
  };
  if (opts.cookie) headers.cookie = opts.cookie;
  return new Request(`http://site.test${path}`, { method: "POST", headers, body: JSON.stringify(body) });
}

function dbUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    username: "ed",
    email: "ed@example.com",
    password_hash: bcrypt.hashSync("correct-password-1", 4),
    is_active: 1,
    session_version: 3,
    totp_secret_enc: encryptSecret(SECRET),
    totp_enabled: 1,
    totp_last_step: null,
    ...overrides,
  };
}

const setCookies = (res: Response) => res.headers.getSetCookie();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ADMIN_SESSION_SECRET", "production-session-secret");
  vi.stubEnv("ADMIN_2FA_ENCRYPTION_KEY", "d".repeat(64));
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/admin/login (2FA branch)", () => {
  it("returns requires2fa and a pending cookie, but no session cookie, when totp is enabled", async () => {
    repo.findActiveAdminByLogin.mockResolvedValue(dbUser());
    const res = await login(post("/api/admin/login", { username: "ed", password: "correct-password-1" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, requires2fa: true });
    const cookies = setCookies(res).join("\n");
    expect(cookies).toContain(`${ADMIN_2FA_PENDING_COOKIE_NAME}=`);
    expect(cookies).not.toContain(`${ADMIN_COOKIE_NAME}=`);
  });

  it("issues a session (uid + sv) directly when totp is disabled", async () => {
    repo.findActiveAdminByLogin.mockResolvedValue(dbUser({ totp_enabled: 0 }));
    const res = await login(post("/api/admin/login", { username: "ed", password: "correct-password-1" }));
    expect(res.status).toBe(200);
    const raw = setCookies(res).find((c) => c.startsWith(`${ADMIN_COOKIE_NAME}=`))!;
    const session = parseAdminSession(decodeURIComponent(raw.split(";")[0].split("=").slice(1).join("=")));
    expect(session).toMatchObject({ uid: 7, sv: 3 });
    expect(setCookies(res).join("\n")).not.toContain(ADMIN_2FA_PENDING_COOKIE_NAME);
  });

  it("rejects a wrong password with 401 and no cookies", async () => {
    repo.findActiveAdminByLogin.mockResolvedValue(dbUser());
    const res = await login(post("/api/admin/login", { username: "ed", password: "wrong" }));
    expect(res.status).toBe(401);
    expect(setCookies(res)).toHaveLength(0);
  });

  it("rejects cross-origin", async () => {
    const res = await login(post("/api/admin/login", { username: "ed", password: "x" }, { origin: "http://evil.test" }));
    expect(res.status).toBe(403);
  });
});

describe("POST /api/admin/login/2fa", () => {
  const pendingCookie = (uid = 7) => `${ADMIN_2FA_PENDING_COOKIE_NAME}=${createPending2faValue(uid, "ed")}`;

  it("returns 401 without a pending cookie", async () => {
    const res = await login2fa(post("/api/admin/login/2fa", { code: "123456" }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("pending_expired");
  });

  it("does not accept a session cookie as a pending cookie", async () => {
    const cookie = `${ADMIN_2FA_PENDING_COOKIE_NAME}=${createAdminSessionValue("ed", 7, 3)}`;
    const res = await login2fa(post("/api/admin/login/2fa", { code: "123456" }, { cookie }));
    expect(res.status).toBe(401);
    expect(repo.findActiveAdminById).not.toHaveBeenCalled();
  });

  it("rejects cross-origin", async () => {
    const res = await login2fa(post("/api/admin/login/2fa", { code: "1" }, { cookie: pendingCookie(), origin: "http://evil.test" }));
    expect(res.status).toBe(403);
  });

  it("returns 401 invalid_code for a wrong code and no session cookie", async () => {
    repo.findActiveAdminById.mockResolvedValue(dbUser());
    const good = generateTotpCode(SECRET, currentTotpStep());
    const bad = good === "000000" ? "000001" : "000000";
    const res = await login2fa(post("/api/admin/login/2fa", { code: bad }, { cookie: pendingCookie() }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("invalid_code");
    expect(setCookies(res)).toHaveLength(0);
  });

  it("rate-limits after 5 attempts", async () => {
    repo.findActiveAdminById.mockResolvedValue(dbUser());
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await login2fa(post("/api/admin/login/2fa", { code: "000000" }, { cookie: pendingCookie(8), ip }));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("rate-limits per user even when the IP changes", async () => {
    repo.findActiveAdminById.mockResolvedValue(dbUser({ id: 9 }));
    let last = 0;
    for (let i = 0; i < 6; i++) {
      last = (await login2fa(post("/api/admin/login/2fa", { code: "000000" }, { cookie: pendingCookie(9) }))).status;
    }
    expect(last).toBe(429);
  });

  it("valid code issues a session and clears the pending cookie", async () => {
    repo.findActiveAdminById.mockResolvedValue(dbUser());
    repo.advanceTotpStep.mockResolvedValue(true);
    const code = generateTotpCode(SECRET, currentTotpStep());
    const res = await login2fa(post("/api/admin/login/2fa", { code }, { cookie: pendingCookie() }));
    expect(res.status).toBe(200);
    const cookies = setCookies(res);
    const sess = cookies.find((c) => c.startsWith(`${ADMIN_COOKIE_NAME}=`))!;
    expect(parseAdminSession(decodeURIComponent(sess.split(";")[0].split("=").slice(1).join("="))))
      .toMatchObject({ uid: 7, sv: 3, actor: "ed" });
    const cleared = cookies.find((c) => c.startsWith(`${ADMIN_2FA_PENDING_COOKIE_NAME}=`))!;
    expect(cleared).toMatch(/Max-Age=0/i);
    expect(cleared.split(";")[0]).toBe(`${ADMIN_2FA_PENDING_COOKIE_NAME}=`);
  });

  it("rejects a replayed code (step already used)", async () => {
    const step = currentTotpStep();
    repo.findActiveAdminById.mockResolvedValue(dbUser({ totp_last_step: step }));
    const res = await login2fa(post("/api/admin/login/2fa", { code: generateTotpCode(SECRET, step) }, { cookie: pendingCookie() }));
    expect(res.status).toBe(401);
    expect(repo.advanceTotpStep).not.toHaveBeenCalled();
  });

  it("a recovery code is consumed once", async () => {
    repo.findActiveAdminById.mockResolvedValue(dbUser());
    repo.consumeRecoveryCode.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const first = await login2fa(post("/api/admin/login/2fa", { recoveryCode: "ABCDE-FGHJK" }, { cookie: pendingCookie() }));
    expect(first.status).toBe(200);
    expect(repo.consumeRecoveryCode).toHaveBeenCalledWith(7, sha256Hex("abcde-fghjk"));
    const second = await login2fa(post("/api/admin/login/2fa", { recoveryCode: "abcde-fghjk" }, { cookie: pendingCookie() }));
    expect(second.status).toBe(401);
  });

  it("rejects when 2FA was disabled or the user is gone", async () => {
    repo.findActiveAdminById.mockResolvedValueOnce(null).mockResolvedValueOnce(dbUser({ id: 11, totp_enabled: 0 }));
    for (let i = 0; i < 2; i++) {
      const res = await login2fa(post("/api/admin/login/2fa", { code: "123456" }, { cookie: pendingCookie(11) }));
      expect(res.status).toBe(401);
    }
  });
});
