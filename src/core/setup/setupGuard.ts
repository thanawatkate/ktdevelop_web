import { timingSafeEqual } from "crypto";

export const SETUP_SECRET_MIN_LENGTH = 12;
export const ADMIN_PASSWORD_MIN_LENGTH = 8;

export interface SetupDbConfig {
  dbHost: string;
  dbPort: number;
  dbUser: string;
  dbPassword: string;
  dbName: string;
}

export interface SetupPayload extends SetupDbConfig {
  secret: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface SetupPayloadError {
  field?: keyof SetupPayload;
  message: string;
}

export type SetupViewState = "locked" | "missing-secret" | "ready";

export interface SetupFormDefaults {
  dbHost: string;
  dbPort: string;
  dbUser: string;
  dbName: string;
}

export interface SetupPageStatus {
  view: SetupViewState;
  enabled: boolean;
  dbReady: boolean;
  completed: boolean;
  secretRequired: boolean;
  message?: string;
  defaults: SetupFormDefaults;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return timingSafeEqual(aBuf, bBuf);
}

export function getConfiguredSetupSecret(): string | null {
  const secret = process.env.SETUP_SECRET?.trim() || null;
  if (!secret || secret.length < SETUP_SECRET_MIN_LENGTH) {
    return null;
  }
  return secret;
}

export function isSetupSecretConfigured(): boolean {
  return getConfiguredSetupSecret() !== null;
}

export function doesSetupSecretMatch(provided: string): boolean {
  const expected = getConfiguredSetupSecret();
  if (!expected || !provided) {
    return false;
  }
  return timingSafeStringEqual(provided, expected);
}

export function getSetupFormDefaults(): SetupFormDefaults {
  return {
    dbHost: process.env.DB_HOST?.trim() || "localhost",
    dbPort: process.env.DB_PORT?.trim() || "3306",
    dbUser: process.env.DB_USER?.trim() || "",
    dbName: process.env.DB_NAME?.trim() || "",
  };
}

export function deriveSetupViewState(input: {
  filesystemLocked: boolean;
  secretConfigured: boolean;
  dbReady: boolean;
  hasCompletedLock: boolean;
  hasAdminUser: boolean;
}): SetupViewState {
  if (input.filesystemLocked) {
    return "locked";
  }
  if (input.dbReady && (input.hasCompletedLock || input.hasAdminUser)) {
    return "locked";
  }
  if (!input.secretConfigured) {
    return "missing-secret";
  }
  return "ready";
}

function readString(body: Record<string, unknown>, key: string): string {
  return typeof body[key] === "string" ? body[key] : "";
}

export function parseSetupPayload(raw: unknown): { ok: true; value: SetupPayload } | { ok: false; error: SetupPayloadError } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: { message: "ข้อมูลที่ส่งมาไม่ถูกต้อง" } };
  }

  const body = raw as Record<string, unknown>;
  const secret = readString(body, "secret");
  const dbHost = readString(body, "dbHost").trim();
  const dbPortRaw =
    typeof body.dbPort === "number" && Number.isFinite(body.dbPort) ? String(body.dbPort) : readString(body, "dbPort").trim();
  const dbUser = readString(body, "dbUser").trim();
  const dbPassword = typeof body.dbPassword === "string" ? body.dbPassword : "";
  const dbName = readString(body, "dbName").trim();
  const username = readString(body, "username").trim();
  const email = readString(body, "email").trim().toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

  if (secret.trim().length < SETUP_SECRET_MIN_LENGTH) {
    return {
      ok: false,
      error: { field: "secret", message: `รหัสติดตั้งต้องมีอย่างน้อย ${SETUP_SECRET_MIN_LENGTH} ตัวอักษร` },
    };
  }
  if (!/^[A-Za-z0-9.-]+$/.test(dbHost) || dbHost.length > 255) {
    return { ok: false, error: { field: "dbHost", message: "DB host ไม่ถูกต้อง" } };
  }
  const dbPort = Number(dbPortRaw);
  if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
    return { ok: false, error: { field: "dbPort", message: "DB port ต้องเป็นตัวเลข 1-65535" } };
  }
  if (!/^[A-Za-z0-9_.-]{1,80}$/.test(dbUser)) {
    return { ok: false, error: { field: "dbUser", message: "DB user ไม่ถูกต้อง" } };
  }
  if (dbPassword.includes("\0") || dbPassword.length > 255) {
    return { ok: false, error: { field: "dbPassword", message: "รหัสผ่านฐานข้อมูลไม่ถูกต้อง" } };
  }
  if (!/^[A-Za-z0-9_]{1,64}$/.test(dbName)) {
    return { ok: false, error: { field: "dbName", message: "ชื่อ database ไม่ถูกต้อง ใช้ได้เฉพาะ a-z, 0-9 และ _" } };
  }
  if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
    return {
      ok: false,
      error: { field: "username", message: "ชื่อผู้ใช้ต้องมี 3-50 ตัว และใช้ได้เฉพาะ a-z, 0-9, จุด, _ และ -" },
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    return { ok: false, error: { field: "email", message: "อีเมลไม่ถูกต้อง" } };
  }
  if (password.length < ADMIN_PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      error: { field: "password", message: `รหัสผ่านแอดมินต้องมีอย่างน้อย ${ADMIN_PASSWORD_MIN_LENGTH} ตัวอักษร` },
    };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: { field: "confirmPassword", message: "รหัสผ่านยืนยันไม่ตรงกัน" } };
  }
  if (password.toLowerCase() === username.toLowerCase() || password.toLowerCase() === email) {
    return { ok: false, error: { field: "password", message: "รหัสผ่านแอดมินต้องไม่ซ้ำกับชื่อผู้ใช้หรืออีเมล" } };
  }

  return {
    ok: true,
    value: {
      secret,
      dbHost,
      dbPort,
      dbUser,
      dbPassword,
      dbName,
      username,
      email,
      password,
      confirmPassword,
    },
  };
}
