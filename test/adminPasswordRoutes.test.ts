// @vitest-environment node
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";

const repo = vi.hoisted(() => ({
  findActiveAdminByEmail: vi.fn(),
  findActiveAdminByLogin: vi.fn(),
  createPasswordReset: vi.fn(),
  findUserByValidResetToken: vi.fn(),
  resetPasswordWithToken: vi.fn(),
}));
const mailer = vi.hoisted(() => ({ sendMail: vi.fn(), createTransport: vi.fn() }));

vi.mock("../src/infrastructure/repositories/AdminUserRepository", () => repo);
vi.mock("nodemailer", () => {
  mailer.createTransport.mockImplementation(() => ({ sendMail: mailer.sendMail }));
  return { default: { createTransport: mailer.createTransport } };
});

import { POST as forgot } from "../src/app/api/admin/password/forgot/route";
import { POST as reset } from "../src/app/api/admin/password/reset/route";
import { sha256Hex } from "../src/core/security/adminTwoFactor";

let ipCounter = 0;
function req(path: string, body: unknown, opts: { origin?: string | null; ip?: string } = {}) {
  const headers: Record<string, string> = {
    host: "site.test",
    "content-type": "application/json",
    "x-real-ip": opts.ip ?? `10.9.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`,
  };
  if (opts.origin !== null) headers.origin = opts.origin ?? "http://site.test";
  return new Request(`http://site.test${path}`, { method: "POST", headers, body: JSON.stringify(body) });
}

const knownUser = { id: 1, username: "admin", email: "admin@example.com" };

beforeEach(() => {
  vi.resetAllMocks();
  mailer.createTransport.mockImplementation(() => ({ sendMail: mailer.sendMail }));
  mailer.sendMail.mockResolvedValue({});
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.com/");
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
  vi.stubEnv("SMTP_HOST", "smtp.test");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/admin/password/forgot", () => {
  it("gives identical status and body for unknown and known emails", async () => {
    repo.findActiveAdminByEmail.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...knownUser, id: 1 });
    const a = await forgot(req("/api/admin/password/forgot", { email: "nobody@example.com" }));
    const b = await forgot(req("/api/admin/password/forgot", { email: "admin@example.com" }));
    expect(a.status).toBe(b.status);
    expect(await a.json()).toEqual(await b.json());
    expect(a.status).toBe(200);
  });

  it("returns the same generic response for a malformed body", async () => {
    const r = new Request("http://site.test/x", {
      method: "POST",
      headers: { host: "site.test", origin: "http://site.test", "x-real-ip": "10.8.0.1" },
      body: "{not json",
    });
    const res = await forgot(r);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
  });

  it("rejects cross-origin requests", async () => {
    const res = await forgot(req("/api/admin/password/forgot", { email: "admin@example.com" }, { origin: "http://evil.test" }));
    expect(res.status).toBe(403);
    expect(repo.findActiveAdminByEmail).not.toHaveBeenCalled();
  });

  it("stores only the token hash and mails a link with #token=", async () => {
    repo.findActiveAdminByEmail.mockResolvedValue(knownUser);
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/webapp");
    await forgot(req("/api/admin/password/forgot", { email: " Admin@Example.com ", locale: "en" }));
    await vi.waitFor(() => expect(mailer.sendMail).toHaveBeenCalled());

    expect(repo.findActiveAdminByEmail).toHaveBeenCalledWith("admin@example.com");
    const [userId, storedHash, , ttl] = repo.createPasswordReset.mock.calls[0];
    expect(userId).toBe(1);
    expect(storedHash).toMatch(/^[0-9a-f]{64}$/);
    expect(ttl).toBe(30);

    const mail = mailer.sendMail.mock.calls[0][0];
    expect(mail.to).toBe("admin@example.com");
    const m = /(https:\/\/[^\s]+)/.exec(mail.text);
    expect(m![1]).toMatch(/^https:\/\/example\.com\/webapp\/admin\/reset-password#token=[\w-]+$/);
    const token = m![1].split("#token=")[1];
    expect(sha256Hex(token)).toBe(storedHash);
    expect(storedHash).not.toBe(token);
    // raw token must not be in anything passed to the repo
    expect(JSON.stringify(repo.createPasswordReset.mock.calls)).not.toContain(token);
  });

  it("omits the base path when it is empty", async () => {
    repo.findActiveAdminByEmail.mockResolvedValue(knownUser);
    await forgot(req("/api/admin/password/forgot", { email: "admin@example.com" }));
    await vi.waitFor(() => expect(mailer.sendMail).toHaveBeenCalled());
    expect(mailer.sendMail.mock.calls[0][0].text).toContain("https://example.com/admin/reset-password#token=");
  });

  it("stays silent (200, no mail) once the per-email limit is hit", async () => {
    repo.findActiveAdminByEmail.mockResolvedValue(knownUser);
    const email = "limited@example.com";
    for (let i = 0; i < 3; i++) {
      await forgot(req("/api/admin/password/forgot", { email }));
    }
    await vi.waitFor(() => expect(repo.createPasswordReset).toHaveBeenCalledTimes(3));
    const res = await forgot(req("/api/admin/password/forgot", { email }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    await new Promise((r) => setTimeout(r, 20));
    expect(repo.createPasswordReset).toHaveBeenCalledTimes(3);
  });

  it("returns 429 when the per-IP limit is exceeded", async () => {
    const ip = "10.7.7.7";
    let last = 200;
    for (let i = 0; i < 6; i++) {
      last = (await forgot(req("/api/admin/password/forgot", { email: `u${i}@example.com` }, { ip }))).status;
    }
    expect(last).toBe(429);
  });

  it("sends nothing when NEXT_PUBLIC_SITE_URL is unset, but still responds 200", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    const res = await forgot(req("/api/admin/password/forgot", { email: "admin@example.com" }));
    expect(res.status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(mailer.sendMail).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/password/reset", () => {
  const strong = "a-very-long-passphrase";

  it("rejects cross-origin", async () => {
    const res = await reset(req("/api/admin/password/reset", { token: "t", password: strong }, { origin: "http://evil.test" }));
    expect(res.status).toBe(403);
  });

  it("rejects missing, oversized and unknown/expired/used tokens with invalid_token", async () => {
    repo.findUserByValidResetToken.mockResolvedValue(null);
    for (const token of ["", "x".repeat(201), "unknown"]) {
      const res = await reset(req("/api/admin/password/reset", { token, password: strong }));
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe("invalid_token");
    }
    expect(repo.resetPasswordWithToken).not.toHaveBeenCalled();
    expect(repo.findUserByValidResetToken).toHaveBeenCalledWith(sha256Hex("unknown"));
  });

  it("rejects a weak password and does not consume the token", async () => {
    repo.findUserByValidResetToken.mockResolvedValue(knownUser);
    const short = await reset(req("/api/admin/password/reset", { token: "tok", password: "short" }));
    expect(short.status).toBe(400);
    expect((await short.json()).code).toBe("password_too_short");
    const same = await reset(req("/api/admin/password/reset", { token: "tok", password: "admin@example.com" }));
    expect((await same.json()).code).toBe("password_same_as_identity");
    const long = await reset(req("/api/admin/password/reset", { token: "tok", password: "ก".repeat(30) }));
    expect((await long.json()).code).toBe("password_too_long");
    expect(repo.resetPasswordWithToken).not.toHaveBeenCalled();
  });

  it("succeeds: passes token hash + bcrypt hash to the single repo transaction, no TOTP calls", async () => {
    repo.findUserByValidResetToken.mockResolvedValue(knownUser);
    repo.resetPasswordWithToken.mockResolvedValue(knownUser);
    const res = await reset(req("/api/admin/password/reset", { token: "tok", password: strong, locale: "en" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(repo.resetPasswordWithToken).toHaveBeenCalledTimes(1);
    const [hash, pwHash] = repo.resetPasswordWithToken.mock.calls[0];
    expect(hash).toBe(sha256Hex("tok"));
    expect(pwHash).toMatch(/^\$2[aby]\$12\$/);
    expect(pwHash).not.toContain(strong);
    // only reset-related repo functions are used (TOTP functions are not even exposed to this route)
    await vi.waitFor(() => expect(mailer.sendMail).toHaveBeenCalled());
    expect(mailer.sendMail.mock.calls[0][0].to).toBe("admin@example.com");
  });

  it("reports invalid_token when the token is consumed concurrently", async () => {
    repo.findUserByValidResetToken.mockResolvedValue(knownUser);
    repo.resetPasswordWithToken.mockResolvedValue(null);
    const res = await reset(req("/api/admin/password/reset", { token: "tok", password: strong }));
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("invalid_token");
  });

  it("rate-limits by IP", async () => {
    repo.findUserByValidResetToken.mockResolvedValue(null);
    const ip = "10.6.6.6";
    let last = 0;
    for (let i = 0; i < 6; i++) {
      last = (await reset(req("/api/admin/password/reset", { token: "t", password: strong }, { ip }))).status;
    }
    expect(last).toBe(429);
  });

  it("returns 400 on a malformed body", async () => {
    const r = new Request("http://site.test/x", {
      method: "POST",
      headers: { host: "site.test", origin: "http://site.test", "x-real-ip": "10.5.5.5" },
      body: "nope",
    });
    expect((await reset(r)).status).toBe(400);
  });
});
