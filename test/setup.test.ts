import { describe, it, expect, afterEach } from "vitest";
import {
  ADMIN_PASSWORD_MIN_LENGTH,
  SETUP_SECRET_MIN_LENGTH,
  deriveSetupViewState,
  doesSetupSecretMatch,
  getConfiguredSetupSecret,
  isSetupSecretConfigured,
  parseSetupPayload,
} from "../src/core/setup/setupGuard";
import { mergeEnvFile, serializeEnvValue } from "../src/core/setup/envFile";
import { SETUP_SCHEMA_STATEMENTS, WEB_SETUP_MIGRATION_NAME } from "../src/infrastructure/db/setupSchema";

const originalSecret = process.env.SETUP_SECRET;

const validPayload = {
  secret: "super-secret-setup-key",
  dbHost: "localhost",
  dbPort: "3306",
  dbUser: "kt_user",
  dbPassword: "p@ss word#1",
  dbName: "kt_ktdevelop",
  username: "admin",
  email: "admin@example.com",
  password: "Password123",
  confirmPassword: "Password123",
};

describe("web setup guard", () => {
  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.SETUP_SECRET;
    } else {
      process.env.SETUP_SECRET = originalSecret;
    }
  });

  it("treats missing or short SETUP_SECRET as not preconfigured", () => {
    delete process.env.SETUP_SECRET;
    expect(isSetupSecretConfigured()).toBe(false);

    process.env.SETUP_SECRET = "short";
    expect(isSetupSecretConfigured()).toBe(false);
    expect(SETUP_SECRET_MIN_LENGTH).toBeGreaterThan(8);
  });

  it("matches SETUP_SECRET in constant time when configured", () => {
    process.env.SETUP_SECRET = "super-secret-setup-key";
    expect(getConfiguredSetupSecret()).toBe("super-secret-setup-key");
    expect(doesSetupSecretMatch("super-secret-setup-key")).toBe(true);
    expect(doesSetupSecretMatch("wrong-secret-key!!!!")).toBe(false);
  });

  it("locks the page when setup already completed even without a secret", () => {
    expect(
      deriveSetupViewState({
        filesystemLocked: false,
        secretConfigured: false,
        dbReady: true,
        hasCompletedLock: true,
        hasAdminUser: true,
      })
    ).toBe("locked");
  });

  it("locks the page when the filesystem marker exists", () => {
    expect(
      deriveSetupViewState({
        filesystemLocked: true,
        secretConfigured: false,
        dbReady: false,
        hasCompletedLock: false,
        hasAdminUser: false,
      })
    ).toBe("locked");
  });

  it("asks for SETUP_SECRET before showing the form", () => {
    expect(
      deriveSetupViewState({
        filesystemLocked: false,
        secretConfigured: false,
        dbReady: false,
        hasCompletedLock: false,
        hasAdminUser: false,
      })
    ).toBe("missing-secret");
  });

  it("shows the form when the current .env cannot connect yet", () => {
    expect(
      deriveSetupViewState({
        filesystemLocked: false,
        secretConfigured: true,
        dbReady: false,
        hasCompletedLock: false,
        hasAdminUser: false,
      })
    ).toBe("ready");
  });

  it("is ready when secret is configured and setup is not complete", () => {
    expect(
      deriveSetupViewState({
        filesystemLocked: false,
        secretConfigured: true,
        dbReady: true,
        hasCompletedLock: false,
        hasAdminUser: false,
      })
    ).toBe("ready");
  });

  it("rejects invalid setup payloads", () => {
    expect(parseSetupPayload(null).ok).toBe(false);
    expect(parseSetupPayload({ ...validPayload, username: "ab" }).ok).toBe(false);
    expect(parseSetupPayload({ ...validPayload, dbName: "bad-name" }).ok).toBe(false);
    expect(parseSetupPayload({ ...validPayload, secret: "short" }).ok).toBe(false);
  });

  it("accepts a valid setup payload including database settings", () => {
    const parsed = parseSetupPayload({ ...validPayload, dbPort: 3306 });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.email).toBe("admin@example.com");
      expect(parsed.value.dbName).toBe("kt_ktdevelop");
      expect(parsed.value.dbPort).toBe(3306);
      expect(parsed.value.password.length).toBeGreaterThanOrEqual(ADMIN_PASSWORD_MIN_LENGTH);
    }
  });

  it("rejects a password that matches the username", () => {
    const parsed = parseSetupPayload({
      ...validPayload,
      username: "adminuser",
      password: "adminuser",
      confirmPassword: "adminuser",
    });
    expect(parsed.ok).toBe(false);
  });
});

describe("env file merge", () => {
  it("quotes values that contain spaces or special characters", () => {
    expect(serializeEnvValue("abc")).toBe("abc");
    expect(serializeEnvValue("p@ss word#1")).toBe('"p@ss word#1"');
  });

  it("updates existing keys and appends missing ones", () => {
    const merged = mergeEnvFile("DB_HOST=old\nDB_NAME=keep\n", {
      DB_HOST: "localhost",
      DB_USER: "kt_user",
    });
    expect(merged).toContain("DB_HOST=localhost");
    expect(merged).toContain("DB_NAME=keep");
    expect(merged).toContain("DB_USER=kt_user");
  });
});

describe("web setup schema", () => {
  it("creates the same core tables as the CLI migration plus a lock table", () => {
    const sql = SETUP_SCHEMA_STATEMENTS.join("\n");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS user_groups");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS admin_users");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS portfolios");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS contacts");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS app_setup");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS migrations");
    expect(sql).toContain("VARCHAR(255)");
    expect(WEB_SETUP_MIGRATION_NAME).toBe("20260421000001-initial-schema");
  });
});
