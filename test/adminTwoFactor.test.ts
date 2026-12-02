import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";

const repo = vi.hoisted(() => ({
  advanceTotpStep: vi.fn(),
  consumeRecoveryCode: vi.fn(),
  findActiveAdminById: vi.fn(),
}));
const cookieStore = vi.hoisted(() => ({ value: undefined as string | undefined }));

vi.mock("../src/infrastructure/repositories/AdminUserRepository", () => repo);
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.value !== undefined && name === "admin_session" ? { value: cookieStore.value } : undefined),
  }),
}));

import {
  generateRecoveryCodes,
  normalizeRecoveryCode,
  sha256Hex,
  verifyAndConsumeRecoveryCode,
  verifyAndConsumeTotp,
} from "../src/core/security/adminTwoFactor";
import { encryptSecret } from "../src/core/security/secretBox";
import { base32Encode, currentTotpStep, generateTotpCode } from "../src/core/security/totp";
import { createAdminSessionValue } from "../src/core/security/adminAuth";
import { denyUnlessAdminSession, requireAdminSession } from "../src/core/security/adminSession";

const SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

function user(overrides: Record<string, unknown> = {}) {
  return {
    id: 3,
    username: "ed",
    email: "ed@example.com",
    password_hash: "x",
    is_active: 1,
    session_version: 2,
    totp_secret_enc: encryptSecret(SECRET),
    totp_enabled: 1,
    totp_last_step: null,
    ...overrides,
  } as never;
}

beforeEach(() => {
  vi.stubEnv("ADMIN_2FA_ENCRYPTION_KEY", "c".repeat(64));
  vi.stubEnv("ADMIN_SESSION_SECRET", "production-session-secret");
  vi.resetAllMocks();
  cookieStore.value = undefined;
});
afterEach(() => vi.unstubAllEnvs());

describe("adminTwoFactor", () => {
  it("generates 10 unique recovery codes with matching sha256 hashes", () => {
    const { plain, hashes } = generateRecoveryCodes();
    expect(plain).toHaveLength(10);
    expect(new Set(plain).size).toBe(10);
    plain.forEach((c, i) => {
      expect(c).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/);
      expect(hashes[i]).toBe(sha256Hex(c));
    });
  });

  it("accepts a valid code and records the step", async () => {
    repo.advanceTotpStep.mockResolvedValue(true);
    const step = currentTotpStep();
    expect(await verifyAndConsumeTotp(user(), generateTotpCode(SECRET, step))).toBe(true);
    expect(repo.advanceTotpStep).toHaveBeenCalledWith(3, step);
  });

  it("rejects a wrong code without touching the repo", async () => {
    const good = generateTotpCode(SECRET, currentTotpStep());
    const bad = good === "000000" ? "000001" : "000000";
    expect(await verifyAndConsumeTotp(user(), bad)).toBe(false);
    expect(repo.advanceTotpStep).not.toHaveBeenCalled();
  });

  it("rejects replay: step <= last used step", async () => {
    const step = currentTotpStep();
    const code = generateTotpCode(SECRET, step);
    expect(await verifyAndConsumeTotp(user({ totp_last_step: step }), code)).toBe(false);
    expect(await verifyAndConsumeTotp(user({ totp_last_step: step + 5 }), code)).toBe(false);
    expect(repo.advanceTotpStep).not.toHaveBeenCalled();
  });

  it("rejects when repo reports the step was already advanced (race)", async () => {
    repo.advanceTotpStep.mockResolvedValue(false);
    expect(await verifyAndConsumeTotp(user(), generateTotpCode(SECRET, currentTotpStep()))).toBe(false);
  });

  it("rejects when the user has no TOTP secret", async () => {
    expect(await verifyAndConsumeTotp(user({ totp_secret_enc: null }), "123456")).toBe(false);
  });

  it("consumes a recovery code by hash of the normalized value", async () => {
    repo.consumeRecoveryCode.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(normalizeRecoveryCode("  ABCDE-FGHJK ")).toBe("abcde-fghjk");
    expect(await verifyAndConsumeRecoveryCode(user(), " ABCDE-FGHJK ")).toBe(true);
    expect(repo.consumeRecoveryCode).toHaveBeenCalledWith(3, sha256Hex("abcde-fghjk"));
    // second use: repo says already consumed
    expect(await verifyAndConsumeRecoveryCode(user(), "abcde-fghjk")).toBe(false);
  });

  it("rejects malformed recovery codes before hitting the repo", async () => {
    expect(await verifyAndConsumeRecoveryCode(user(), "nope")).toBe(false);
    expect(repo.consumeRecoveryCode).not.toHaveBeenCalled();
  });
});

describe("adminSession (DB-verified)", () => {
  it("returns null with no cookie", async () => {
    expect(await requireAdminSession()).toBeNull();
    const res = await denyUnlessAdminSession();
    expect(res?.status).toBe(401);
  });

  it("accepts a cookie whose sv matches the DB", async () => {
    cookieStore.value = createAdminSessionValue("ed", 3, 2)!;
    repo.findActiveAdminById.mockResolvedValue(user());
    const s = await requireAdminSession();
    expect(s?.uid).toBe(3);
    expect(await denyUnlessAdminSession()).toBeNull();
  });

  it("rejects a stale session_version", async () => {
    cookieStore.value = createAdminSessionValue("ed", 3, 1)!;
    repo.findActiveAdminById.mockResolvedValue(user());
    expect(await requireAdminSession()).toBeNull();
  });

  it("rejects when the user is inactive/missing", async () => {
    cookieStore.value = createAdminSessionValue("ed", 3, 2)!;
    repo.findActiveAdminById.mockResolvedValue(null);
    expect(await requireAdminSession()).toBeNull();
  });
});
