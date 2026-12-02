import { randomBytes } from "crypto";
import { existsSync } from "fs";
import { readFile, writeFile } from "fs/promises";
import path from "path";
import mysql from "mysql2/promise";
import type { Connection, Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { hashPassword } from "../../core/security/adminUserAuth";
import { mergeEnvFile } from "../../core/setup/envFile";
import {
  deriveSetupViewState,
  getSetupFormDefaults,
  isSetupSecretConfigured,
  type SetupDbConfig,
  type SetupPageStatus,
} from "../../core/setup/setupGuard";
import { dbPool, reconfigureDbPoolFromEnv } from "../db";
import {
  ADMIN_2FA_COLUMNS_ALTER,
  SETUP_SCHEMA_STATEMENTS,
  WEB_SETUP_EXTRA_MIGRATIONS,
  WEB_SETUP_LOCK_NAME,
  WEB_SETUP_MIGRATION_NAME,
} from "./setupSchema";
import defaultContent from "./defaultContent.json";

export type SetupStatus = SetupPageStatus;

export const SETUP_COMPLETE_FILENAME = ".setup-complete";

type Queryable = Pool | PoolConnection | Connection;

interface TableNameRow extends RowDataPacket {
  TABLE_NAME: string;
}

export function getSetupCompletePath(): string {
  return path.join(process.cwd(), SETUP_COMPLETE_FILENAME);
}

export function isFilesystemSetupLocked(): boolean {
  return existsSync(getSetupCompletePath());
}

export function getEnvFilePath(): string {
  return path.join(process.cwd(), ".env");
}

export function sanitizeDbError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "Database error";
  if (/access denied/i.test(raw)) {
    return "ชื่อผู้ใช้หรือรหัสผ่านฐานข้อมูลไม่ถูกต้อง ตรวจ DB user และรหัสผ่านจาก cPanel";
  }
  if (/unknown database/i.test(raw)) {
    return "ยังไม่มี database ตามชื่อที่กรอก กรุณาสร้างใน cPanel ก่อน";
  }
  if (/econnrefused|enotfound|etimedout|connect/i.test(raw)) {
    return "เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจ host/port และการอนุญาต Remote MySQL";
  }
  return "เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจค่า MySQL ที่กรอกในฟอร์ม";
}

function applyEnvUpdates(updates: Record<string, string>): void {
  for (const [key, value] of Object.entries(updates)) {
    process.env[key] = value;
  }
}

async function writeEnvUpdates(updates: Record<string, string>): Promise<void> {
  const envPath = getEnvFilePath();
  let existing = "";
  try {
    existing = await readFile(envPath, "utf8");
  } catch {
    try {
      existing = await readFile(path.join(process.cwd(), ".env.example"), "utf8");
    } catch {
      existing = "";
    }
  }

  const merged = mergeEnvFile(existing, updates);
  await writeFile(envPath, merged, { encoding: "utf8", mode: 0o600 });
}

async function tableNames(db: Queryable): Promise<Set<string>> {
  const [rows] = await db.query<TableNameRow[]>(
    `SELECT TABLE_NAME
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME IN ('app_setup', 'admin_users')`
  );
  return new Set(rows.map((row) => String(row.TABLE_NAME).toLowerCase()));
}

export async function isSetupCompleted(db: Queryable = dbPool): Promise<boolean> {
  const names = await tableNames(db);

  if (names.has("app_setup")) {
    const [lockRows] = await db.query<RowDataPacket[]>("SELECT id FROM app_setup WHERE id = 1 LIMIT 1");
    if (lockRows.length > 0) {
      return true;
    }
  }

  if (names.has("admin_users")) {
    const [adminRows] = await db.query<RowDataPacket[]>("SELECT id FROM admin_users LIMIT 1");
    if (adminRows.length > 0) {
      return true;
    }
  }

  return false;
}

export async function getSetupStatus(): Promise<SetupStatus> {
  const secretRequired = isSetupSecretConfigured();
  const defaults = getSetupFormDefaults();
  const filesystemLocked = isFilesystemSetupLocked();

  if (filesystemLocked) {
    return {
      view: "locked",
      enabled: secretRequired,
      dbReady: false,
      completed: true,
      secretRequired,
      defaults: { dbHost: "localhost", dbPort: "3306", dbUser: "", dbName: "" },
    };
  }

  try {
    await dbPool.query("SELECT 1");
  } catch (error) {
    const view = deriveSetupViewState({
      filesystemLocked: false,
      secretConfigured: secretRequired,
      dbReady: false,
      hasCompletedLock: false,
      hasAdminUser: false,
    });
    return {
      view,
      enabled: secretRequired,
      dbReady: false,
      completed: false,
      secretRequired,
      defaults: view === "ready" ? defaults : { dbHost: "localhost", dbPort: "3306", dbUser: "", dbName: "" },
      message: sanitizeDbError(error),
    };
  }

  const completed = await isSetupCompleted();
  const view = deriveSetupViewState({
    filesystemLocked: false,
    secretConfigured: secretRequired,
    dbReady: true,
    hasCompletedLock: completed,
    hasAdminUser: completed,
  });
  return {
    view,
    enabled: secretRequired,
    dbReady: true,
    completed,
    secretRequired,
    defaults: view === "ready" ? defaults : { dbHost: "localhost", dbPort: "3306", dbUser: "", dbName: "" },
  };
}

export async function verifyDbConfig(input: SetupDbConfig): Promise<{ completed: boolean }> {
  const conn = await mysql.createConnection({
    host: input.dbHost,
    port: input.dbPort,
    user: input.dbUser,
    password: input.dbPassword,
    database: input.dbName,
  });
  try {
    await conn.query("SELECT 1");
    return { completed: await isSetupCompleted(conn) };
  } finally {
    await conn.end();
  }
}

export async function persistSetupEnv(input: SetupDbConfig): Promise<void> {
  const updates: Record<string, string> = {
    DB_HOST: input.dbHost,
    DB_PORT: String(input.dbPort),
    DB_USER: input.dbUser,
    DB_PASSWORD: input.dbPassword,
    DB_NAME: input.dbName,
  };

  if (!process.env.ADMIN_SESSION_SECRET?.trim() || process.env.ADMIN_SESSION_SECRET.trim().length < 16) {
    updates.ADMIN_SESSION_SECRET = randomBytes(32).toString("hex");
  }

  if (!/^[0-9a-fA-F]{64}$/.test(process.env.ADMIN_2FA_ENCRYPTION_KEY?.trim() ?? "")) {
    updates.ADMIN_2FA_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  }

  await writeEnvUpdates(updates);
  applyEnvUpdates(updates);
  await reconfigureDbPoolFromEnv();
}

export async function runWebSetup(input: SetupDbConfig & { username: string; email: string; password: string }): Promise<void> {
  const passwordHash = await hashPassword(input.password);
  const conn = await mysql.createConnection({
    host: input.dbHost,
    port: input.dbPort,
    user: input.dbUser,
    password: input.dbPassword,
    database: input.dbName,
  });

  try {
    const [lockRows] = await conn.query<RowDataPacket[]>("SELECT GET_LOCK(?, 10) AS got", [WEB_SETUP_LOCK_NAME]);
    if (!lockRows[0] || Number(lockRows[0].got) !== 1) {
      throw new Error("มีอีกคำขอกำลังติดตั้งอยู่ กรุณารอสักครู่แล้วลองใหม่");
    }

    if (await isSetupCompleted(conn)) {
      throw new Error("ระบบติดตั้งแล้ว ไม่สามารถรันซ้ำได้");
    }

    for (const sql of SETUP_SCHEMA_STATEMENTS) {
      await conn.query(sql);
    }

    const [columnRows] = await conn.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admin_users' AND COLUMN_NAME = 'session_version'`
    );
    if (columnRows.length === 0) {
      await conn.query(ADMIN_2FA_COLUMNS_ALTER);
    }

    for (const migrationName of [WEB_SETUP_MIGRATION_NAME, ...WEB_SETUP_EXTRA_MIGRATIONS]) {
      const [existingMigrations] = await conn.query<RowDataPacket[]>(
        "SELECT id FROM migrations WHERE name = ? LIMIT 1",
        [migrationName]
      );
      if (existingMigrations.length === 0) {
        await conn.query("INSERT INTO migrations (name, run_on) VALUES (?, NOW())", [migrationName]);
      }
    }

    await seedDefaultContent(conn);

    const [[groupRow]] = await conn.query<RowDataPacket[]>("SELECT id FROM user_groups WHERE code = ? LIMIT 1", [
      "admin",
    ]);

    if (!groupRow?.id) {
      throw new Error("สร้างกลุ่ม admin ไม่สำเร็จ");
    }

    await conn.query(
      `INSERT INTO admin_users (user_group_id, username, email, password_hash, is_active)
       VALUES (?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         user_group_id = VALUES(user_group_id),
         email = VALUES(email),
         password_hash = VALUES(password_hash),
         is_active = 1,
         updated_at = CURRENT_TIMESTAMP`,
      [groupRow.id, input.username, input.email, passwordHash]
    );

    await conn.query(
      `INSERT INTO app_setup (id, completed_at, completed_by)
       VALUES (1, NOW(), ?)
       ON DUPLICATE KEY UPDATE completed_at = VALUES(completed_at), completed_by = VALUES(completed_by)`,
      [input.username]
    );
  } finally {
    try {
      await conn.query("SELECT RELEASE_LOCK(?)", [WEB_SETUP_LOCK_NAME]);
    } catch {
      // Ignore unlock failures so the original error is preserved.
    }
    await conn.end();
  }
}

export async function markSetupComplete(): Promise<void> {
  await writeFile(getSetupCompletePath(), `${new Date().toISOString()}\n`, { encoding: "utf8", mode: 0o600 });
}

async function seedDefaultContent(conn: Connection): Promise<void> {
  const locales = Object.keys(defaultContent) as Array<keyof typeof defaultContent>;
  for (const locale of locales) {
    const sections = defaultContent[locale] as Record<string, Record<string, string>>;
    for (const [section, entries] of Object.entries(sections)) {
      for (const [key, value] of Object.entries(entries)) {
        await conn.query(
          `INSERT INTO localized_content (locale, section, key_name, content)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE content = VALUES(content), updatedAt = CURRENT_TIMESTAMP`,
          [locale, section, key, value]
        );
      }
    }
  }
}
