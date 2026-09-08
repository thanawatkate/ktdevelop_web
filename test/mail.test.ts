import { describe, it, expect, afterEach, vi } from "vitest";
import { isMailConfigured } from "../src/lib/mail";
import { isTranslateEnabled } from "../src/lib/translateEnabled";

describe("optional mail notifications", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is off until SMTP host and notify address are set", () => {
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("CONTACT_NOTIFY_TO", "");
    expect(isMailConfigured()).toBe(false);
  });

  it("is on when SMTP host and notify address are set", () => {
    vi.stubEnv("SMTP_HOST", "mail.example.com");
    vi.stubEnv("CONTACT_NOTIFY_TO", "ops@example.com");
    expect(isMailConfigured()).toBe(true);
  });
});

describe("translate helper flag", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is disabled by default", () => {
    vi.stubEnv("TRANSLATE_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_TRANSLATE_ENABLED", "");
    expect(isTranslateEnabled()).toBe(false);
  });

  it("can be enabled from the server flag", () => {
    vi.stubEnv("TRANSLATE_ENABLED", "true");
    expect(isTranslateEnabled()).toBe(true);
  });
});
