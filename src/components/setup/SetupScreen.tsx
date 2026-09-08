"use client";

import { FormEvent, useState } from "react";
import { SETUP_SECRET_MIN_LENGTH, type SetupPageStatus } from "../../core/setup/setupGuard";
import { apiFetch } from "../../lib/apiFetch";
import { withBasePath } from "../../lib/basePath";

interface SetupScreenProps {
  status: SetupPageStatus;
}

function StatusCard({
  title,
  description,
  href,
  hrefLabel,
}: {
  title: string;
  description: string;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 px-4">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />
      <div className="relative w-full max-w-md">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl">
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">{description}</p>
          {href && hrefLabel ? (
            <a
              href={href}
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500"
            >
              {hrefLabel}
            </a>
          ) : null}
        </div>
        <p className="mt-6 text-center text-xs text-slate-600">KT Develop — Setup</p>
      </div>
    </div>
  );
}

export function SetupScreen({ status }: SetupScreenProps) {
  const [secret, setSecret] = useState("");
  const [dbHost, setDbHost] = useState(status.defaults.dbHost);
  const [dbPort, setDbPort] = useState(status.defaults.dbPort);
  const [dbUser, setDbUser] = useState(status.defaults.dbUser);
  const [dbPassword, setDbPassword] = useState("");
  const [dbName, setDbName] = useState(status.defaults.dbName);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (status.view === "locked" || done) {
    return (
      <StatusCard
        title="ติดตั้งแล้ว"
        description="ระบบพร้อมใช้งานแล้ว หน้าติดตั้งถูกล็อก ไม่สามารถรันซ้ำได้"
        href={withBasePath("/admin/login")}
        hrefLabel="ไปหน้าเข้าสู่ระบบ"
      />
    );
  }

  if (status.view === "missing-secret") {
    return (
      <StatusCard
        title="ยังไม่พร้อมติดตั้ง"
        description={`ใส่ SETUP_SECRET ใน .env หรือ environment ของโฮสต์ ให้ยาวอย่างน้อย ${SETUP_SECRET_MIN_LENGTH} ตัวอักษร แล้วรีสตาร์ทแอป ก่อนเปิดหน้านี้ใหม่`}
      />
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await apiFetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret,
          dbHost,
          dbPort,
          dbUser,
          dbPassword,
          dbName,
          username,
          email,
          password,
          confirmPassword,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "ติดตั้งไม่สำเร็จ");
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ติดตั้งไม่สำเร็จ");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-white/5 py-3 px-4 text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:bg-white/10";

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />

      <div className="relative w-full max-w-lg">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl">
          <div className="mb-8 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-white">ติดตั้งระบบ</h1>
            <p className="mt-2 text-sm text-slate-400">
              กรอก MySQL จาก cPanel ระบบจะเขียน .env สร้างตาราง และสร้างแอดมินให้
            </p>
          </div>

          <ol className="mb-6 list-decimal space-y-1 pl-5 text-sm text-slate-400">
            <li>สร้าง database + user ใน cPanel (MySQL Databases) ให้เรียบร้อย</li>
            <li>กรอกค่า MySQL ด้านล่าง ไม่ใช่รหัสล็อกอิน cPanel</li>
            <li>ตั้งรหัสติดตั้งและบัญชีแอดมิน หน้านี้จะถูกล็อกหลังสำเร็จ</li>
          </ol>

          {status.message && (
            <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
              <p className="text-sm text-amber-200">
                ยังใช้ค่าใน .env ปัจจุบันเชื่อมต่อไม่ได้ กรอกค่าจาก cPanel แล้วกดติดตั้งได้เลย
              </p>
            </div>
          )}

          {error && (
            <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3">
              <p className="text-sm text-rose-300">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">ฐานข้อมูล MySQL</p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="dbHost" className="mb-2 block text-sm font-medium text-slate-300">
                  Host
                </label>
                <input
                  id="dbHost"
                  type="text"
                  value={dbHost}
                  onChange={(e) => setDbHost(e.target.value)}
                  className={inputClass}
                  placeholder="localhost"
                  autoComplete="off"
                  required
                />
              </div>
              <div>
                <label htmlFor="dbPort" className="mb-2 block text-sm font-medium text-slate-300">
                  Port
                </label>
                <input
                  id="dbPort"
                  type="text"
                  inputMode="numeric"
                  value={dbPort}
                  onChange={(e) => setDbPort(e.target.value)}
                  className={inputClass}
                  placeholder="3306"
                  autoComplete="off"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="dbName" className="mb-2 block text-sm font-medium text-slate-300">
                Database name
              </label>
              <input
                id="dbName"
                type="text"
                value={dbName}
                onChange={(e) => setDbName(e.target.value)}
                className={inputClass}
                placeholder="username_ktdevelop"
                autoComplete="off"
                required
              />
            </div>

            <div>
              <label htmlFor="dbUser" className="mb-2 block text-sm font-medium text-slate-300">
                Database user
              </label>
              <input
                id="dbUser"
                type="text"
                value={dbUser}
                onChange={(e) => setDbUser(e.target.value)}
                className={inputClass}
                placeholder="username_dbuser"
                autoComplete="off"
                required
              />
            </div>

            <div>
              <label htmlFor="dbPassword" className="mb-2 block text-sm font-medium text-slate-300">
                Database password
              </label>
              <input
                id="dbPassword"
                type="password"
                value={dbPassword}
                onChange={(e) => setDbPassword(e.target.value)}
                className={inputClass}
                autoComplete="new-password"
              />
            </div>

            <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">บัญชีแอดมินเว็บ</p>

            <div>
              <label htmlFor="secret" className="mb-2 block text-sm font-medium text-slate-300">
                รหัสติดตั้ง (SETUP_SECRET)
              </label>
              <input
                id="secret"
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                className={inputClass}
                autoComplete="off"
                minLength={SETUP_SECRET_MIN_LENGTH}
                required
              />
              <p className="mt-1 text-xs text-slate-500">
                ใส่รหัสเดียวกับ SETUP_SECRET ที่ตั้งใน environment
              </p>
            </div>

            <div>
              <label htmlFor="username" className="mb-2 block text-sm font-medium text-slate-300">
                ชื่อผู้ใช้แอดมิน
              </label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={inputClass}
                placeholder="admin"
                autoComplete="username"
                required
              />
            </div>

            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-300">
                อีเมลแอดมิน
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="admin@example.com"
                autoComplete="email"
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-300">
                รหัสผ่านแอดมิน
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pr-12`}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-500 transition hover:text-slate-300"
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                >
                  {showPassword ? "ซ่อน" : "แสดง"}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium text-slate-300">
                ยืนยันรหัสผ่านแอดมิน
              </label>
              <input
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputClass}
                autoComplete="new-password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="relative mt-2 w-full overflow-hidden rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "กำลังติดตั้ง..." : "บันทึก .env และติดตั้งระบบ"}
            </button>
          </form>
        </div>
        <p className="mt-6 text-center text-xs text-slate-600">หลังติดตั้งสำเร็จ หน้านี้จะถูกล็อก และควรลบ SETUP_SECRET ออกจาก .env</p>
      </div>
    </div>
  );
}
