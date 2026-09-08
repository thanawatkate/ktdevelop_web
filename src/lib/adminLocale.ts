export function resolveAdminLocale(value: string | undefined): "th" | "en" {
  return value === "en" ? "en" : "th";
}
