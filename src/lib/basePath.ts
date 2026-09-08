export function getBasePath(): string {
  const raw = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
  if (!raw || raw === "/") {
    return "";
  }
  return raw.startsWith("/") ? raw.replace(/\/$/, "") : `/${raw.replace(/\/$/, "")}`;
}

export function withBasePath(path: string): string {
  const base = getBasePath();
  if (!path.startsWith("/")) {
    return path;
  }
  if (!base) {
    return path;
  }
  if (path === base || path.startsWith(`${base}/`)) {
    return path;
  }
  return `${base}${path}`;
}

export function assetUrl(url: string | null | undefined): string {
  if (!url) {
    return "";
  }
  if (/^(https?:|data:|blob:)/i.test(url)) {
    return url;
  }
  return withBasePath(url);
}
