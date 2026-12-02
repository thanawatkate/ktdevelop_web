import { ResultSetHeader, RowDataPacket } from "mysql2";
import { dbPool } from "../db";

export interface AdminUserRecord {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  is_active: number;
  session_version: number;
  totp_secret_enc: string | null;
  totp_enabled: number;
  totp_last_step: number | null;
}

type AdminUserRow = AdminUserRecord & RowDataPacket;

const USER_COLUMNS = `id, username, email, password_hash, is_active, session_version,
  totp_secret_enc, totp_enabled, totp_last_step`;

export async function findActiveAdminByLogin(usernameOrEmail: string): Promise<AdminUserRecord | null> {
  const normalized = usernameOrEmail.trim().toLowerCase();
  const [rows] = await dbPool.query<AdminUserRow[]>(
    `SELECT ${USER_COLUMNS} FROM admin_users
     WHERE is_active = 1 AND (LOWER(username) = ? OR LOWER(email) = ?)
     LIMIT 1`,
    [normalized, normalized]
  );
  return rows[0] ?? null;
}

export async function findActiveAdminByEmail(email: string): Promise<AdminUserRecord | null> {
  const [rows] = await dbPool.query<AdminUserRow[]>(
    `SELECT ${USER_COLUMNS} FROM admin_users WHERE is_active = 1 AND LOWER(email) = ? LIMIT 1`,
    [email.trim().toLowerCase()]
  );
  return rows[0] ?? null;
}

export async function findActiveAdminById(id: number): Promise<AdminUserRecord | null> {
  const [rows] = await dbPool.query<AdminUserRow[]>(
    `SELECT ${USER_COLUMNS} FROM admin_users WHERE is_active = 1 AND id = ? LIMIT 1`,
    [id]
  );
  return rows[0] ?? null;
}

export async function setPendingTotpSecret(userId: number, encryptedSecret: string): Promise<void> {
  await dbPool.query(
    `UPDATE admin_users SET totp_secret_enc = ?, totp_enabled = 0, totp_last_step = NULL WHERE id = ?`,
    [encryptedSecret, userId]
  );
}

/** Replay guard: succeeds only when the step is newer than the stored one. */
export async function advanceTotpStep(userId: number, step: number): Promise<boolean> {
  const [result] = await dbPool.query<ResultSetHeader>(
    `UPDATE admin_users SET totp_last_step = ?
     WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)`,
    [step, userId, step]
  );
  return result.affectedRows > 0;
}

/**
 * Enables TOTP, bumps session_version (evicts other sessions) and stores recovery codes.
 * Returns the new session_version, or null if 2FA was already enabled (nothing changed).
 */
export async function enableTotp(userId: number, step: number, codeHashes: string[]): Promise<number | null> {
  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query<ResultSetHeader>(
      `UPDATE admin_users
       SET totp_enabled = 1, totp_last_step = ?, session_version = session_version + 1
       WHERE id = ? AND totp_enabled = 0`,
      [step, userId]
    );
    if (result.affectedRows === 0) {
      await conn.rollback();
      return null;
    }
    const [rows] = await conn.query<RowDataPacket[]>(`SELECT session_version FROM admin_users WHERE id = ?`, [userId]);
    await conn.query(`DELETE FROM admin_recovery_codes WHERE admin_user_id = ?`, [userId]);
    for (const hash of codeHashes) {
      await conn.query(`INSERT INTO admin_recovery_codes (admin_user_id, code_hash) VALUES (?, ?)`, [userId, hash]);
    }
    await conn.commit();
    return Number(rows[0].session_version);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function replaceRecoveryCodes(userId: number, codeHashes: string[]): Promise<void> {
  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(`DELETE FROM admin_recovery_codes WHERE admin_user_id = ?`, [userId]);
    for (const hash of codeHashes) {
      await conn.query(`INSERT INTO admin_recovery_codes (admin_user_id, code_hash) VALUES (?, ?)`, [userId, hash]);
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function disableTotp(userId: number): Promise<void> {
  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `UPDATE admin_users
       SET totp_secret_enc = NULL, totp_enabled = 0, totp_last_step = NULL, session_version = session_version + 1
       WHERE id = ?`,
      [userId]
    );
    await conn.query(`DELETE FROM admin_recovery_codes WHERE admin_user_id = ?`, [userId]);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/** Atomically consumes a recovery code. Returns true if one matching unused code was marked used. */
export async function consumeRecoveryCode(userId: number, codeHash: string): Promise<boolean> {
  const [result] = await dbPool.query<ResultSetHeader>(
    `UPDATE admin_recovery_codes SET used_at = NOW()
     WHERE admin_user_id = ? AND code_hash = ? AND used_at IS NULL`,
    [userId, codeHash]
  );
  return result.affectedRows > 0;
}

export async function countUnusedRecoveryCodes(userId: number): Promise<number> {
  const [rows] = await dbPool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM admin_recovery_codes WHERE admin_user_id = ? AND used_at IS NULL`,
    [userId]
  );
  return Number(rows[0]?.total ?? 0);
}

export async function createPasswordReset(
  userId: number,
  tokenHash: string,
  ip: string | null,
  ttlMinutes: number
): Promise<void> {
  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(`DELETE FROM admin_password_resets WHERE admin_user_id = ? AND used_at IS NULL`, [userId]);
    await conn.query(
      `INSERT INTO admin_password_resets (admin_user_id, token_hash, expires_at, ip)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)`,
      [userId, tokenHash, ttlMinutes, ip ? ip.slice(0, 45) : null]
    );
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function findUserByValidResetToken(
  tokenHash: string
): Promise<{ id: number; username: string; email: string } | null> {
  const [rows] = await dbPool.query<RowDataPacket[]>(
    `SELECT u.id, u.username, u.email
     FROM admin_password_resets r
     JOIN admin_users u ON u.id = r.admin_user_id
     WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW() AND u.is_active = 1
     LIMIT 1`,
    [tokenHash]
  );
  if (!rows[0]) {
    return null;
  }
  return { id: Number(rows[0].id), username: String(rows[0].username), email: String(rows[0].email) };
}

/**
 * Consumes a reset token and sets the new password in one transaction.
 * Bumps session_version (revokes sessions). Does not touch TOTP.
 */
export async function resetPasswordWithToken(
  tokenHash: string,
  newPasswordHash: string
): Promise<{ id: number; username: string; email: string } | null> {
  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT r.id AS reset_id, u.id, u.username, u.email
       FROM admin_password_resets r
       JOIN admin_users u ON u.id = r.admin_user_id
       WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > NOW() AND u.is_active = 1
       LIMIT 1
       FOR UPDATE`,
      [tokenHash]
    );
    const row = rows[0];
    if (!row) {
      await conn.rollback();
      return null;
    }
    await conn.query(
      `UPDATE admin_users
       SET password_hash = ?, password_changed_at = NOW(), session_version = session_version + 1
       WHERE id = ?`,
      [newPasswordHash, row.id]
    );
    await conn.query(`UPDATE admin_password_resets SET used_at = NOW() WHERE id = ?`, [row.reset_id]);
    await conn.query(`DELETE FROM admin_password_resets WHERE admin_user_id = ? AND id <> ?`, [row.id, row.reset_id]);
    await conn.commit();
    return { id: Number(row.id), username: String(row.username), email: String(row.email) };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
