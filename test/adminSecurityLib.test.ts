import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";

const nm = vi.hoisted(() => ({ sendMail: vi.fn(), createTransport: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: nm.createTransport } }));

import { passwordChangedMail, passwordResetMail, sendMail } from "../src/lib/mail";
import { checkRateLimit, RATE_LIMITS } from "../src/lib/rateLimit";
import th from "../messages/th.json";
import en from "../messages/en.json";

describe("sendMail", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    nm.createTransport.mockImplementation(() => ({ sendMail: nm.sendMail }));
    nm.sendMail.mockResolvedValue({});
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns false without SMTP_HOST and never creates a transport", async () => {
    vi.stubEnv("SMTP_HOST", "");
    expect(await sendMail({ to: "a@b.co", subject: "s", text: "t" })).toBe(false);
    expect(nm.createTransport).not.toHaveBeenCalled();
  });

  it("sends via SMTP using only SMTP_HOST (no CONTACT_NOTIFY_TO needed)", async () => {
    vi.stubEnv("SMTP_HOST", "smtp.test");
    vi.stubEnv("CONTACT_NOTIFY_TO", "");
    vi.stubEnv("SMTP_PORT", "465");
    vi.stubEnv("SMTP_USER", "u");
    vi.stubEnv("SMTP_PASS", "p");
    vi.stubEnv("SMTP_FROM", "noreply@test");
    expect(await sendMail({ to: "a@b.co", subject: "x".repeat(300), text: "t" })).toBe(true);
    expect(nm.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: "smtp.test", port: 465, secure: true, auth: { user: "u", pass: "p" } })
    );
    const sent = nm.sendMail.mock.calls[0][0];
    expect(sent).toMatchObject({ from: "noreply@test", to: "a@b.co", text: "t" });
    expect(sent.subject).toHaveLength(200);
  });

  it("returns false (does not throw) when the transport fails", async () => {
    vi.stubEnv("SMTP_HOST", "smtp.test");
    nm.sendMail.mockRejectedValue(new Error("boom"));
    expect(await sendMail({ to: "a@b.co", subject: "s", text: "t" })).toBe(false);
  });
});

describe("mail templates", () => {
  it("reset mail embeds the link in both locales", () => {
    const link = "https://example.com/admin/reset-password#token=abc";
    for (const locale of ["th", "en"] as const) {
      const m = passwordResetMail(locale, link);
      expect(m.subject).toBeTruthy();
      expect(m.text).toContain(link);
      expect(m.text).toContain("30");
    }
    expect(passwordResetMail("en", link).subject).not.toBe(passwordResetMail("th", link).subject);
  });

  it("changed mail differs by locale and falls back to th", () => {
    expect(passwordChangedMail("en").text).toMatch(/changed/i);
    expect(passwordChangedMail("th").text).not.toBe(passwordChangedMail("en").text);
    expect(passwordChangedMail("xx" as never).text).toBe(passwordChangedMail("th").text);
  });
});

describe("rateLimit config for auth flows", () => {
  it("defines the new limits", () => {
    expect(RATE_LIMITS.adminTwoFactor.maxRequests).toBe(5);
    expect(RATE_LIMITS.passwordForgotEmail).toEqual({ maxRequests: 3, windowMs: 60 * 60 * 1000 });
    expect(RATE_LIMITS.passwordForgotIp.maxRequests).toBe(5);
    expect(RATE_LIMITS.passwordReset.maxRequests).toBe(5);
  });

  it("enforces the per-email limit and recovers after the window", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
      const key = "pwforgot-email:test-recover";
      for (let i = 0; i < 3; i++) expect(checkRateLimit(key, RATE_LIMITS.passwordForgotEmail)).toBe(true);
      expect(checkRateLimit(key, RATE_LIMITS.passwordForgotEmail)).toBe(false);
      vi.setSystemTime(new Date("2026-01-01T01:00:01Z"));
      expect(checkRateLimit(key, RATE_LIMITS.passwordForgotEmail)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps keys independent", () => {
    const cfg = { maxRequests: 1, windowMs: 60000 };
    expect(checkRateLimit("indep-a", cfg)).toBe(true);
    expect(checkRateLimit("indep-b", cfg)).toBe(true);
    expect(checkRateLimit("indep-a", cfg)).toBe(false);
  });
});

describe("admin i18n keys", () => {
  function collect(value: unknown, prefix = ""): string[] {
    if (!value || typeof value !== "object" || Array.isArray(value)) return prefix ? [prefix] : [];
    return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => collect(v, prefix ? `${prefix}.${k}` : k));
  }

  it("every key under admin exists in both th and en with non-empty text", () => {
    const thKeys = collect((th as Record<string, unknown>).admin, "admin").sort();
    const enKeys = collect((en as Record<string, unknown>).admin, "admin").sort();
    expect(thKeys.length).toBeGreaterThan(0);
    expect(thKeys).toEqual(enKeys);
    const get = (root: unknown, key: string) =>
      key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], root);
    for (const key of thKeys) {
      expect(String(get(th, key)).trim(), `th ${key}`).not.toBe("");
      expect(String(get(en, key)).trim(), `en ${key}`).not.toBe("");
    }
  });
});
