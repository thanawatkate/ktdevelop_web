import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { ContactRepository } from "../../../infrastructure/repositories/ContactRepository";
import { SubmitContactForm } from "../../../core/use-cases/SubmitContactForm";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../../lib/rateLimit";
import { extensionForDocumentMime, matchesDocumentSignature } from "../../../lib/uploads";
import { publicErrorMessage } from "../../../lib/publicError";
import { isSameOriginRequest } from "../../../lib/sameOrigin";
import { sendContactNotification } from "../../../lib/mail";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_FILE_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const contactRepository = new ContactRepository();
const submitContactForm = new SubmitContactForm(contactRepository);

function getStringField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function persistUploadedFile(file: File): Promise<string> {
  const ext = extensionForDocumentMime(file.type);
  if (!ext) {
    throw new Error("Only PDF, DOC, and DOCX files are allowed.");
  }

  const uploadDir = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadDir, { recursive: true });

  const storedName = `${Date.now()}-${randomUUID()}${ext}`;
  const diskPath = path.join(uploadDir, storedName);

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!matchesDocumentSignature(file.type, buffer)) {
    throw new Error("Only PDF, DOC, and DOCX files are allowed.");
  }
  await writeFile(diskPath, buffer);

  return `/uploads/${storedName}`;
}

function validateUploadedFile(file: File): void {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("File size must not exceed 10MB.");
  }

  if (!ALLOWED_FILE_TYPES.has(file.type)) {
    throw new Error("Only PDF, DOC, and DOCX files are allowed.");
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }

    const clientIp = getClientIp(request);
    if (!checkRateLimit(`contact:${clientIp}`, RATE_LIMITS.contactForm)) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Please try again later." },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const honeypot = getStringField(formData, "website") || getStringField(formData, "company");
    if (honeypot.trim()) {
      return NextResponse.json({ success: true }, { status: 201 });
    }

    const senderName = getStringField(formData, "sender_name") || getStringField(formData, "senderName");
    const email = getStringField(formData, "email");
    const phone = getStringField(formData, "phone") || null;
    const lineId = getStringField(formData, "line_id") || null;
    const facebookUrl = getStringField(formData, "facebook_url") || null;
    const instagramHandle = getStringField(formData, "instagram_handle") || null;
    const subject = getStringField(formData, "subject");
    const message = getStringField(formData, "message");

    let fileUrl: string | null = null;
    const fileField = formData.get("file");

    if (fileField instanceof File && fileField.size > 0) {
      validateUploadedFile(fileField);
      fileUrl = await persistUploadedFile(fileField);
    }

    await submitContactForm.execute({
      senderName,
      email,
      phone,
      lineId,
      facebookUrl,
      instagramHandle,
      subject,
      message,
      fileUrl,
    });

    await sendContactNotification({
      senderName,
      email,
      subject,
      message,
      phone,
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    const known =
      error instanceof Error &&
      /10MB|PDF, DOC, and DOCX|sender|email|subject|message/i.test(error.message)
        ? error.message
        : publicErrorMessage(error, "Unable to submit contact form.");

    return NextResponse.json(
      {
        success: false,
        error: known,
      },
      { status: 400 }
    );
  }
}
