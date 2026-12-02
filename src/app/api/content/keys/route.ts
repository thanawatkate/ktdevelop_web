import { NextResponse } from "next/server";
import { ContentRepository } from "../../../../infrastructure/repositories/ContentRepository";
import { requireAdminSession } from "../../../../core/security/adminSession";
import { publicErrorMessage } from "../../../../lib/publicError";
import { isSameOriginRequest } from "../../../../lib/sameOrigin";

const contentRepository = new ContentRepository();

async function isAuthorized(): Promise<boolean> {
  return (await requireAdminSession()) !== null;
}

export async function DELETE(request: Request) {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }

    const payload = (await request.json()) as { locale?: unknown; section?: unknown; keys?: unknown };
    const locale = typeof payload.locale === "string" ? payload.locale.trim() : "";
    const section = typeof payload.section === "string" ? payload.section.trim() : "";

    if (!locale || !section) {
      return NextResponse.json({ success: false, error: "locale and section are required." }, { status: 400 });
    }

    if (!Array.isArray(payload.keys) || payload.keys.length === 0) {
      return NextResponse.json({ success: false, error: "keys must be a non-empty array." }, { status: 400 });
    }

    const keys = (payload.keys as unknown[]).filter((k): k is string => typeof k === "string" && k.trim().length > 0);
    if (keys.length === 0) {
      return NextResponse.json({ success: false, error: "No valid keys provided." }, { status: 400 });
    }

    const ok = await contentRepository.deleteKeys(locale, section, keys);
    if (!ok) {
      return NextResponse.json({ success: false, error: "Unable to delete keys." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: publicErrorMessage(error, "Unable to delete keys.") },
      { status: 500 }
    );
  }
}
