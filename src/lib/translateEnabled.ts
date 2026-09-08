export function isTranslateEnabled(): boolean {
  const explicit = process.env.TRANSLATE_ENABLED?.trim().toLowerCase();
  const published = process.env.NEXT_PUBLIC_TRANSLATE_ENABLED?.trim().toLowerCase();
  return explicit === "true" || published === "true";
}
