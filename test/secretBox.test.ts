import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { decryptSecret, encryptSecret } from "../src/core/security/secretBox";

const KEY_A = "a".repeat(64);
const KEY_B = "b".repeat(64);

describe("secretBox", () => {
  beforeEach(() => vi.stubEnv("ADMIN_2FA_ENCRYPTION_KEY", KEY_A));
  afterEach(() => vi.unstubAllEnvs());

  it("round-trips and uses a fresh IV each time", () => {
    const a = encryptSecret("JBSWY3DPEHPK3PXP");
    const b = encryptSecret("JBSWY3DPEHPK3PXP");
    expect(a).not.toBe(b);
    expect(a.startsWith("v1.")).toBe(true);
    expect(decryptSecret(a)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("fails on tampered ciphertext", () => {
    const parts = encryptSecret("secret-value").split(".");
    const ct = Buffer.from(parts[3], "base64url");
    ct[0] ^= 1;
    parts[3] = ct.toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });

  it("fails on tampered tag", () => {
    const parts = encryptSecret("secret-value").split(".");
    const tag = Buffer.from(parts[2], "base64url");
    tag[0] ^= 1;
    parts[2] = tag.toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });

  it("fails with the wrong key", () => {
    const enc = encryptSecret("secret-value");
    vi.stubEnv("ADMIN_2FA_ENCRYPTION_KEY", KEY_B);
    expect(() => decryptSecret(enc)).toThrow();
  });

  it("rejects unsupported formats", () => {
    expect(() => decryptSecret("v2.a.b.c")).toThrow();
    expect(() => decryptSecret("garbage")).toThrow();
  });

  it("throws when the key is missing or too short", () => {
    vi.stubEnv("ADMIN_2FA_ENCRYPTION_KEY", "");
    expect(() => encryptSecret("x")).toThrow(/ADMIN_2FA_ENCRYPTION_KEY/);
    vi.stubEnv("ADMIN_2FA_ENCRYPTION_KEY", "abcd");
    expect(() => encryptSecret("x")).toThrow();
    vi.stubEnv("ADMIN_2FA_ENCRYPTION_KEY", "z".repeat(64));
    expect(() => encryptSecret("x")).toThrow();
  });
});
