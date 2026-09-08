import { NextResponse } from "next/server";
import {
  doesSetupSecretMatch,
  isSetupSecretConfigured,
  parseSetupPayload,
} from "../../../core/setup/setupGuard";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "../../../lib/rateLimit";
import { isSameOriginRequest } from "../../../lib/sameOrigin";
import { withBasePath } from "../../../lib/basePath";
import {
  getSetupStatus,
  markSetupComplete,
  persistSetupEnv,
  runWebSetup,
  sanitizeDbError,
  verifyDbConfig,
} from "../../../infrastructure/db/webSetup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const status = await getSetupStatus();
  const locked = status.completed || status.view === "locked";
  return NextResponse.json({
    success: true,
    view: status.view,
    enabled: status.enabled,
    dbReady: status.dbReady,
    completed: status.completed,
    secretRequired: status.secretRequired,
    message: status.message ?? null,
    defaults: locked
      ? { dbHost: "", dbPort: "3306", dbUser: "", dbName: "" }
      : status.defaults,
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });
  }

  const clientIp = getClientIp(request);
  if (!checkRateLimit(`setup:${clientIp}`, RATE_LIMITS.webSetup)) {
    return NextResponse.json(
      { success: false, error: "พยายามติดตั้งบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" },
      { status: 429 }
    );
  }

  const status = await getSetupStatus();
  if (status.completed || status.view === "locked") {
    return NextResponse.json(
      { success: false, error: "ระบบติดตั้งแล้ว หน้านี้ถูกล็อก" },
      { status: 403 }
    );
  }

  if (!isSetupSecretConfigured()) {
    return NextResponse.json(
      { success: false, error: "ยังไม่ได้ตั้ง SETUP_SECRET ใน environment" },
      { status: 503 }
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "ข้อมูลที่ส่งมาไม่ถูกต้อง" }, { status: 400 });
  }

  const parsed = parseSetupPayload(raw);
  if (!parsed.ok) {
    return NextResponse.json({ success: false, error: parsed.error.message }, { status: 400 });
  }

  if (!doesSetupSecretMatch(parsed.value.secret)) {
    return NextResponse.json({ success: false, error: "รหัสติดตั้งไม่ถูกต้อง" }, { status: 401 });
  }

  try {
    const check = await verifyDbConfig(parsed.value);
    if (check.completed) {
      return NextResponse.json(
        { success: false, error: "ฐานข้อมูลนี้ติดตั้งแล้ว ไม่สามารถรันซ้ำได้" },
        { status: 403 }
      );
    }
  } catch (error) {
    return NextResponse.json({ success: false, error: sanitizeDbError(error) }, { status: 503 });
  }

  try {
    await persistSetupEnv(parsed.value);
    await runWebSetup(parsed.value);
    await markSetupComplete();
  } catch (error) {
    const message = error instanceof Error ? error.message : "ติดตั้งไม่สำเร็จ";
    if (/eacces|erofs|permission/i.test(message)) {
      return NextResponse.json(
        { success: false, error: "แอปไม่มีสิทธิ์เขียนไฟล์ .env กรุณาให้สิทธิ์เขียนที่โฟลเดอร์โปรเจกต์" },
        { status: 500 }
      );
    }
    const alreadyDone = /ติดตั้งแล้ว/.test(message);
    return NextResponse.json({ success: false, error: message }, { status: alreadyDone ? 403 : 500 });
  }

  return NextResponse.json({
    success: true,
    message: "บันทึก .env สร้างตาราง และบัญชีแอดมินเรียบร้อยแล้ว",
    loginPath: withBasePath("/admin/login"),
  });
}
