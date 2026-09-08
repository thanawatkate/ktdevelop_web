const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const DOCUMENT_EXTENSIONS: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};

export function extensionForImageMime(mimeType: string): string | null {
  return IMAGE_EXTENSIONS[mimeType] ?? null;
}

export function extensionForDocumentMime(mimeType: string): string | null {
  return DOCUMENT_EXTENSIONS[mimeType] ?? null;
}

function startsWithBytes(buffer: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => buffer[index] === byte);
}

export function matchesImageSignature(mimeType: string, buffer: Uint8Array): boolean {
  if (buffer.length < 12) {
    return false;
  }
  if (mimeType === "image/jpeg") {
    return startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
  }
  if (mimeType === "image/png") {
    return startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47]);
  }
  if (mimeType === "image/gif") {
    return startsWithBytes(buffer, [0x47, 0x49, 0x46, 0x38]);
  }
  if (mimeType === "image/webp") {
    return startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46]) && buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50;
  }
  return false;
}

export function matchesDocumentSignature(mimeType: string, buffer: Uint8Array): boolean {
  if (mimeType === "application/pdf") {
    return buffer.length >= 4 && startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46]);
  }
  if (buffer.length < 8) {
    return false;
  }
  if (mimeType === "application/msword") {
    return startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0]);
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]);
  }
  return false;
}
