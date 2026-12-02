"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { apiFetch } from "../../lib/apiFetch";
import { apiErrorMessage } from "./apiErrorMessage";

type Mode = "idle" | "setup" | "disable" | "regenerate";

interface SetupData {
  qrDataUrl: string;
  secret: string;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500";
const PRIMARY_BUTTON =
  "rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60";
const SECONDARY_BUTTON =
  "rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";

export function AdminSecurityPanel({ initialEnabled }: { initialEnabled: boolean }) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [mode, setMode] = useState<Mode>("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setMode("idle");
    setPassword("");
    setCode("");
    setSetup(null);
    setError(null);
  }

  async function post(path: string, body: Record<string, string>) {
    const response = await apiFetch(path, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    return { ok: response.ok && Boolean(result?.success), result };
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch {
      setError(t("genericError"));
    } finally {
      setBusy(false);
    }
  }

  function startSetup(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { ok, result } = await post("/api/admin/2fa/setup", { password });
      if (!ok) {
        setError(apiErrorMessage(t, result, "genericError"));
        return;
      }
      setSetup({ qrDataUrl: result.qrDataUrl, secret: result.secret });
      setPassword("");
    });
  }

  function confirmEnable(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { ok, result } = await post("/api/admin/2fa/enable", { code });
      if (!ok) {
        setError(apiErrorMessage(t, result, "genericError"));
        return;
      }
      setRecoveryCodes(result.recoveryCodes as string[]);
      setEnabled(true);
      reset();
    });
  }

  function confirmDisable(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { ok, result } = await post("/api/admin/2fa/disable", { password, code });
      if (!ok) {
        setError(apiErrorMessage(t, result, "genericError"));
        return;
      }
      // Disabling bumps the session version, so the current session is no longer valid.
      router.replace("/admin/login");
      router.refresh();
    });
  }

  function confirmRegenerate(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { ok, result } = await post("/api/admin/2fa/recovery", { password, code });
      if (!ok) {
        setError(apiErrorMessage(t, result, "genericError"));
        return;
      }
      setRecoveryCodes(result.recoveryCodes as string[]);
      reset();
    });
  }

  const passwordField = (
    <div>
      <label htmlFor="sec-password" className="mb-1 block text-sm font-medium text-slate-700">
        {t("tfaPasswordLabel")}
      </label>
      <input
        id="sec-password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={INPUT_CLASS}
        autoComplete="current-password"
        required
      />
    </div>
  );

  const codeField = (
    <div>
      <label htmlFor="sec-code" className="mb-1 block text-sm font-medium text-slate-700">
        {t("tfaEnterCode")}
      </label>
      <input
        id="sec-code"
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className={INPUT_CLASS}
        inputMode="numeric"
        autoComplete="one-time-code"
        required
      />
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t("securityTitle")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("securityDesc")}</p>
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">{t("tfaTitle")}</h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
            }`}
          >
            {enabled ? t("tfaStatusOn") : t("tfaStatusOff")}
          </span>
        </div>

        {error ? <p className="text-sm text-rose-600">{error}</p> : null}

        {recoveryCodes ? (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="text-sm font-semibold text-amber-900">{t("tfaRecoveryTitle")}</h3>
            <p className="text-sm text-amber-800">{t("tfaRecoveryNote")}</p>
            <ul className="grid grid-cols-2 gap-2 font-mono text-sm text-slate-900">
              {recoveryCodes.map((item) => (
                <li key={item} className="rounded bg-white px-2 py-1">
                  {item}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setRecoveryCodes(null)} className={PRIMARY_BUTTON}>
              {t("tfaRecoveryDone")}
            </button>
          </div>
        ) : null}

        {!recoveryCodes && mode === "idle" ? (
          <div className="flex flex-wrap gap-2">
            {enabled ? (
              <>
                <button type="button" onClick={() => setMode("regenerate")} className={SECONDARY_BUTTON}>
                  {t("tfaRegenerate")}
                </button>
                <button type="button" onClick={() => setMode("disable")} className={SECONDARY_BUTTON}>
                  {t("tfaDisable")}
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setMode("setup")} className={PRIMARY_BUTTON}>
                {t("tfaStart")}
              </button>
            )}
          </div>
        ) : null}

        {mode === "setup" && !setup ? (
          <form onSubmit={startSetup} className="max-w-sm space-y-3">
            {passwordField}
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
                {busy ? t("tfaWorking") : t("tfaStart")}
              </button>
              <button type="button" onClick={reset} className={SECONDARY_BUTTON}>
                {t("tfaCancel")}
              </button>
            </div>
          </form>
        ) : null}

        {mode === "setup" && setup ? (
          <form onSubmit={confirmEnable} className="max-w-sm space-y-3">
            <p className="text-sm text-slate-600">{t("tfaScan")}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrDataUrl} alt="QR" width={220} height={220} className="rounded-lg border border-slate-200" />
            <p className="text-xs text-slate-500">
              {t("tfaManualKey")}: <span className="select-all font-mono text-slate-800">{setup.secret}</span>
            </p>
            {codeField}
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
                {busy ? t("tfaWorking") : t("tfaConfirmEnable")}
              </button>
              <button type="button" onClick={reset} className={SECONDARY_BUTTON}>
                {t("tfaCancel")}
              </button>
            </div>
          </form>
        ) : null}

        {mode === "disable" || mode === "regenerate" ? (
          <form onSubmit={mode === "disable" ? confirmDisable : confirmRegenerate} className="max-w-sm space-y-3">
            {passwordField}
            {codeField}
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
                {busy ? t("tfaWorking") : mode === "disable" ? t("tfaDisable") : t("tfaRegenerate")}
              </button>
              <button type="button" onClick={reset} className={SECONDARY_BUTTON}>
                {t("tfaCancel")}
              </button>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}
