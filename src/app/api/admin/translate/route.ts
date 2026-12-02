import { denyUnlessAdminSession } from "../../../../core/security/adminSession";
import { NextResponse } from "next/server";
import { translate } from "@vitalets/google-translate-api";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../../../lib/rateLimit";
import { publicErrorMessage } from "../../../../lib/publicError";
import { isSameOriginRequest } from "../../../../lib/sameOrigin";
import { isTranslateEnabled } from "../../../../lib/translateEnabled";

interface TranslatePayload {
  text?: unknown;
  sourceLanguage?: unknown;
  targetLanguage?: unknown;
}

const MAX_TEXT_LENGTH = 5000;
const ALLOWED_LANGUAGES = new Set(["th", "en"]);

/**
 * Translation using @vitalets/google-translate-api (no API key required).
 * This is an unofficial client; keep usage admin-only and rate-limited.
 */
export async function POST(request: Request) {
  const denied = await denyUnlessAdminSession();
  if (denied) return denied;
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
    }

    if (!isTranslateEnabled()) {
      return NextResponse.json(
        { success: false, error: "Translation is disabled. Set TRANSLATE_ENABLED=true to use it." },
        { status: 503 }
      );
    }

    const clientIp = getClientIp(request);
    if (!checkRateLimit(`translate:${clientIp}`, RATE_LIMITS.translate)) {
      return NextResponse.json(
        { success: false, error: "Too many translation requests. Please try again later." },
        { status: 429 }
      );
    }

    const body: TranslatePayload = await request.json();
    const text = typeof body.text === "string" ? body.text : "";
    const sourceLanguage = typeof body.sourceLanguage === "string" ? body.sourceLanguage : "th";
    const targetLanguage = typeof body.targetLanguage === "string" ? body.targetLanguage : "en";

    if (!text.trim()) {
      return NextResponse.json(
        { success: false, error: "Text is required and must be non-empty" },
        { status: 400 }
      );
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return NextResponse.json(
        { success: false, error: `Text must be at most ${MAX_TEXT_LENGTH} characters.` },
        { status: 400 }
      );
    }

    if (!ALLOWED_LANGUAGES.has(sourceLanguage) || !ALLOWED_LANGUAGES.has(targetLanguage)) {
      return NextResponse.json({ success: false, error: "Unsupported language." }, { status: 400 });
    }

    if (sourceLanguage === targetLanguage) {
      return NextResponse.json({
        success: true,
        original: text,
        translated: text,
        sourceLanguage,
        targetLanguage,
      });
    }

    const result = await translate(text, {
      from: sourceLanguage,
      to: targetLanguage,
    });

    return NextResponse.json({
      success: true,
      original: text,
      translated: result.text,
      sourceLanguage,
      targetLanguage,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: publicErrorMessage(error, "Translation failed") },
      { status: 500 }
    );
  }
}
