export function serializeEnvValue(value: string): string {
  if (value === "") {
    return "";
  }
  if (/^[A-Za-z0-9_./:@+-]+$/.test(value)) {
    return value;
  }
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
}

export function mergeEnvFile(existing: string, updates: Record<string, string>): string {
  const normalized = existing.replace(/\r\n/g, "\n");
  const lines = normalized.length > 0 ? normalized.split("\n") : [];
  const seen = new Set<string>();

  const next = lines.map((line) => {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=/);
    if (!match) {
      return line;
    }
    const key = match[1];
    if (!(key in updates)) {
      return line;
    }
    seen.add(key);
    return `${key}=${serializeEnvValue(updates[key])}`;
  });

  const missing = Object.keys(updates).filter((key) => !seen.has(key));
  if (missing.length > 0) {
    if (next.length > 0 && next[next.length - 1] !== "") {
      next.push("");
    }
    for (const key of missing) {
      next.push(`${key}=${serializeEnvValue(updates[key])}`);
    }
  }

  let merged = next.join("\n");
  if (merged.length > 0 && !merged.endsWith("\n")) {
    merged += "\n";
  }
  return merged;
}
