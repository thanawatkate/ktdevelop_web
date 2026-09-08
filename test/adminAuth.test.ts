import { describe, it, expect, afterEach } from "vitest";
import {
  createAdminSessionValue,
  isSessionAuthorizedByValue,
  parseAdminSession,
  shouldUseSecureCookies,
} from "../src/core/security/adminAuth";
import { extensionForDocumentMime, extensionForImageMime, matchesDocumentSignature, matchesImageSignature } from "../src/lib/uploads";

const original = {
  session: process.env.ADMIN_SESSION_SECRET,
  token: process.env.ADMIN_ACCESS_TOKEN,
  cookieSecure: process.env.COOKIE_SECURE,
};

afterEach(() => {
  process.env.ADMIN_SESSION_SECRET = original.session;
  process.env.ADMIN_ACCESS_TOKEN = original.token;
  process.env.COOKIE_SECURE = original.cookieSecure;
});

describe("admin session", () => {
  it("signs and verifies a session token", () => {
    process.env.ADMIN_SESSION_SECRET = "production-session-secret";
    const token = createAdminSessionValue("editor");
    expect(token).toBeTruthy();
    expect(isSessionAuthorizedByValue(token)).toBe(true);
    expect(parseAdminSession(token)?.actor).toBe("editor");
  });

  it("rejects a tampered session token", () => {
    process.env.ADMIN_SESSION_SECRET = "production-session-secret";
    const token = createAdminSessionValue("editor");
    expect(isSessionAuthorizedByValue(`${token}x`)).toBe(false);
  });

  it("does not treat the raw session secret as a valid cookie", () => {
    process.env.ADMIN_SESSION_SECRET = "production-session-secret";
    expect(isSessionAuthorizedByValue("production-session-secret")).toBe(false);
  });

  it("accepts a configured API access token", () => {
    process.env.ADMIN_SESSION_SECRET = "production-session-secret";
    process.env.ADMIN_ACCESS_TOKEN = "static-api-token-value";
    expect(isSessionAuthorizedByValue("static-api-token-value")).toBe(true);
  });

  it("uses HTTPS forwarded proto for secure cookies", () => {
    delete process.env.COOKIE_SECURE;
    const req = new Request("http://localhost", { headers: { "x-forwarded-proto": "https" } });
    expect(shouldUseSecureCookies(req)).toBe(true);
  });
});

describe("upload extensions", () => {
  it("maps MIME types instead of trusting filenames", () => {
    expect(extensionForImageMime("image/png")).toBe(".png");
    expect(extensionForImageMime("application/x-php")).toBeNull();
    expect(extensionForDocumentMime("application/pdf")).toBe(".pdf");
    expect(extensionForDocumentMime("text/html")).toBeNull();
  });

  it("rejects files whose bytes do not match the declared MIME type", () => {
    const phpBytes = new TextEncoder().encode("<?php echo 1;");
    expect(matchesImageSignature("image/jpeg", phpBytes)).toBe(false);
    expect(matchesDocumentSignature("application/pdf", phpBytes)).toBe(false);
    expect(matchesDocumentSignature("application/pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]))).toBe(true);
  });
});
