import bcrypt from "bcryptjs";
import {
  findActiveAdminByEmail,
  findActiveAdminByLogin,
  type AdminUserRecord,
} from "../../infrastructure/repositories/AdminUserRepository";

const BCRYPT_ROUNDS = 12;

/**
 * Hashes a plaintext password using bcrypt.
 * Used by seed scripts and password-reset flows.
 */
export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, BCRYPT_ROUNDS);
}

let dummyHashPromise: Promise<string> | null = null;

/** A real cost-12 hash (computed once) so unknown-user logins take as long as real ones. */
function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword("dummy-password-for-timing-equalization");
  return dummyHashPromise;
}

export async function verifyAdminPassword(user: AdminUserRecord, password: string): Promise<boolean> {
  if (!password) {
    return false;
  }
  return bcrypt.compare(password, user.password_hash);
}

/** Returns the active admin user when the password matches, otherwise null. */
export async function authenticateDbAdminPassword(
  usernameOrEmail: string,
  password: string
): Promise<AdminUserRecord | null> {
  const normalized = usernameOrEmail.trim().toLowerCase();
  if (!normalized || !password) {
    return null;
  }

  const user = await findActiveAdminByLogin(normalized);
  if (!user) {
    // Run a dummy bcrypt compare to prevent user-enumeration via timing
    await bcrypt.compare(password, await getDummyHash());
    return null;
  }

  return (await bcrypt.compare(password, user.password_hash)) ? user : null;
}

export async function findDbAdminByEmail(email: string): Promise<AdminUserRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  return findActiveAdminByEmail(normalized);
}
