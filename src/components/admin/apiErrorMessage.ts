type Translator = ((key: string) => string) & { has: (key: string) => boolean };

/** Maps an API error `code` to a translated message; falls back to the given key. */
export function apiErrorMessage(t: Translator, result: { code?: unknown } | null, fallbackKey: string): string {
  const code = typeof result?.code === "string" ? result.code : "";
  if (code && t.has(`errCode_${code}`)) {
    return t(`errCode_${code}`);
  }
  return t(fallbackKey);
}
