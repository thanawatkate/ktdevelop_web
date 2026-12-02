export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_BYTES = 72;

export type PasswordPolicyError = "too_short" | "too_long" | "same_as_identity";

export function checkPasswordPolicy(
  password: string,
  identity: { username?: string; email?: string } = {}
): PasswordPolicyError | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return "too_short";
  }
  if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES) {
    return "too_long";
  }
  const lowered = password.trim().toLowerCase();
  if (
    (identity.username && lowered === identity.username.trim().toLowerCase()) ||
    (identity.email && lowered === identity.email.trim().toLowerCase())
  ) {
    return "same_as_identity";
  }
  return null;
}
