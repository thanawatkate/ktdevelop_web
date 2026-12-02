import { describe, it, expect } from "vitest";
import { checkPasswordPolicy } from "../src/core/security/passwordPolicy";

describe("passwordPolicy", () => {
  it("rejects too short", () => {
    expect(checkPasswordPolicy("short123")).toBe("too_short");
    expect(checkPasswordPolicy("a".repeat(11))).toBe("too_short");
  });

  it("accepts exactly 12 chars and exactly 72 bytes", () => {
    expect(checkPasswordPolicy("a".repeat(12))).toBeNull();
    expect(checkPasswordPolicy("a".repeat(72))).toBeNull();
  });

  it("rejects more than 72 bytes, counting multi-byte Thai", () => {
    expect(checkPasswordPolicy("a".repeat(73))).toBe("too_long");
    // 30 Thai chars = 90 bytes
    expect(checkPasswordPolicy("ก".repeat(30))).toBe("too_long");
    // 24 Thai chars = 72 bytes
    expect(checkPasswordPolicy("ก".repeat(24))).toBeNull();
  });

  it("rejects password equal to username or email (case-insensitive)", () => {
    expect(checkPasswordPolicy("administrator", { username: "Administrator" })).toBe("same_as_identity");
    expect(checkPasswordPolicy("admin@example.com", { email: "ADMIN@example.com" })).toBe("same_as_identity");
  });

  it("accepts a valid password", () => {
    expect(checkPasswordPolicy("correct horse battery", { username: "admin", email: "a@b.co" })).toBeNull();
  });
});
