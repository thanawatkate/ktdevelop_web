import { createHash, randomInt } from "node:crypto";
import {
  advanceTotpStep,
  consumeRecoveryCode,
  type AdminUserRecord,
} from "../../infrastructure/repositories/AdminUserRepository";
import { decryptSecret } from "./secretBox";
import { verifyTotp } from "./totp";

export const RECOVERY_CODE_COUNT = 10;
const RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function normalizeRecoveryCode(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function randomChunk(length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)];
  }
  return out;
}

export function generateRecoveryCodes(): { plain: string[]; hashes: string[] } {
  const plain = Array.from({ length: RECOVERY_CODE_COUNT }, () => `${randomChunk(5)}-${randomChunk(5)}`);
  return { plain, hashes: plain.map((code) => sha256Hex(code)) };
}

/** Verifies a TOTP code for the user's enabled secret and consumes the step (replay guard). */
export async function verifyAndConsumeTotp(user: AdminUserRecord, code: string): Promise<boolean> {
  if (!user.totp_secret_enc) {
    return false;
  }
  const secret = decryptSecret(user.totp_secret_enc);
  const step = verifyTotp(secret, code);
  if (step === null) {
    return false;
  }
  const last = user.totp_last_step === null ? null : Number(user.totp_last_step);
  if (last !== null && step <= last) {
    return false;
  }
  return advanceTotpStep(user.id, step);
}

export async function verifyAndConsumeRecoveryCode(user: AdminUserRecord, code: string): Promise<boolean> {
  const normalized = normalizeRecoveryCode(code);
  if (!/^[a-z0-9]{5}-[a-z0-9]{5}$/.test(normalized)) {
    return false;
  }
  return consumeRecoveryCode(user.id, sha256Hex(normalized));
}
