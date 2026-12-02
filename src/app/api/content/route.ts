import { NextResponse } from "next/server";
import { ContentRepository } from "../../../infrastructure/repositories/ContentRepository";
import { requireAdminSession } from "../../../core/security/adminSession";
import { publicErrorMessage } from "../../../lib/publicError";
import { isSameOriginRequest } from "../../../lib/sameOrigin";

const contentRepository = new ContentRepository();

async function isAuthorized(): Promise<boolean> {
  return (await requireAdminSession()) !== null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const locale = searchParams.get("locale") || "th";
    const section = searchParams.get("section");

    // ถ้ามี section ก็ดึงข้อมูลเฉพาะ section นั้น
    if (section) {
      const content = await contentRepository.getBySection(locale, section);
      return NextResponse.json({
        success: true,
        locale,
        section,
        data: content,
      });
    }

    // ถ้าไม่มี section ดึงข้อมูลทั้งหมด
    const allSections = await contentRepository.getAllSections(locale);
    return NextResponse.json({
      success: true,
      locale,
      data: allSections,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: publicErrorMessage(error, "Unable to fetch content.") },
      { status: 500 }
    );
  }
}

interface UpdateContentPayload {
  locale?: unknown;
  section?: unknown;
  entries?: unknown;
}

export async function PATCH(request: Request) {
  try {
    if (!(await isAuthorized())) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }

    const payload = (await request.json()) as UpdateContentPayload;
    const locale = typeof payload.locale === "string" ? payload.locale.trim() : "";
    const section = typeof payload.section === "string" ? payload.section.trim() : "";

    if (!locale || !section) {
      return NextResponse.json(
        { success: false, error: "locale and section are required." },
        { status: 400 }
      );
    }

    if (!payload.entries || typeof payload.entries !== "object" || Array.isArray(payload.entries)) {
      return NextResponse.json(
        { success: false, error: "entries must be an object." },
        { status: 400 }
      );
    }

    const sanitizedEntries: Record<string, string> = {};
    for (const [key, value] of Object.entries(payload.entries as Record<string, unknown>)) {
      if (typeof value === "string") {
        sanitizedEntries[key] = value;
      }
    }

    if (Object.keys(sanitizedEntries).length === 0) {
      return NextResponse.json(
        { success: false, error: "No valid entries provided." },
        { status: 400 }
      );
    }

    const ok = await contentRepository.upsertMany(locale, section, sanitizedEntries);
    if (!ok) {
      return NextResponse.json({ success: false, error: "Unable to update content." }, { status: 500 });
    }

    const updated = await contentRepository.getBySection(locale, section);
    return NextResponse.json({ success: true, locale, section, data: updated });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: publicErrorMessage(error, "Unable to update content.") },
      { status: 500 }
    );
  }
}
