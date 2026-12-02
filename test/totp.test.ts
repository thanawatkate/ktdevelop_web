import { describe, it, expect } from "vitest";
import {
  base32Decode,
  base32Encode,
  buildOtpauthUri,
  generateTotpCode,
  generateTotpSecret,
  verifyTotp,
} from "../src/core/security/totp";

const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

describe("totp", () => {
  it("matches RFC 6238 SHA1 vectors (6 digits)", () => {
    expect(generateTotpCode(RFC_SECRET, Math.floor(59 / 30))).toBe("287082");
    expect(generateTotpCode(RFC_SECRET, Math.floor(1111111109 / 30))).toBe("081804");
  });

  it("round-trips base32", () => {
    const raw = Buffer.from("12345678901234567890", "ascii");
    expect(base32Decode(base32Encode(raw)).equals(raw)).toBe(true);
    const secret = generateTotpSecret();
    expect(base32Encode(base32Decode(secret))).toBe(secret);
    expect(base32Decode("gezd gnbv").length).toBeGreaterThan(0);
  });

  it("rejects invalid base32", () => {
    expect(() => base32Decode("AB1!")).toThrow();
  });

  it("accepts the current step and +/-1 step", () => {
    const now = 1111111109 * 1000;
    const step = Math.floor(1111111109 / 30);
    expect(verifyTotp(RFC_SECRET, "081804", now)).toBe(step);
    expect(verifyTotp(RFC_SECRET, generateTotpCode(RFC_SECRET, step - 1), now)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, generateTotpCode(RFC_SECRET, step + 1), now)).toBe(step + 1);
  });

  it("rejects +/-2 steps", () => {
    const now = 1111111109 * 1000;
    const step = Math.floor(1111111109 / 30);
    expect(verifyTotp(RFC_SECRET, generateTotpCode(RFC_SECRET, step - 2), now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, generateTotpCode(RFC_SECRET, step + 2), now)).toBeNull();
  });

  it("rejects malformed codes and tolerates whitespace", () => {
    const now = 59 * 1000;
    expect(verifyTotp(RFC_SECRET, "12345", now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "abcdef", now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "2870821", now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "287 082", now)).toBe(1);
  });

  it("builds an otpauth URI", () => {
    const uri = buildOtpauthUri(RFC_SECRET, "a@b.com", "KT Develop");
    expect(uri.startsWith("otpauth://totp/KT%20Develop:a%40b.com?")).toBe(true);
    expect(uri).toContain(`secret=${RFC_SECRET}`);
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");
  });
});
