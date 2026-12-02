"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { apiFetch } from "../../lib/apiFetch";
import { AdminAuthCard } from "./AdminAuthCard";
import { apiErrorMessage } from "./apiErrorMessage";

const INPUT_CLASS =
  "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:bg-white/10";

export function AdminResetPasswordForm() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [token, setToken] = useState<string | null>(null);
  const [tokenChecked, setTokenChecked] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const fromHash = params.get("token");
    setToken(fromHash && fromHash.trim() ? fromHash.trim() : null);
    setTokenChecked(true);
    // Remove the token from the address bar / history.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError(t("resetMismatch"));
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await apiFetch("/api/admin/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, locale }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        setError(apiErrorMessage(t, result, "genericError"));
        return;
      }
      setDone(true);
    } catch {
      setError(t("genericError"));
    } finally {
      setIsSubmitting(false);
    }
  }

  const loginLink = (
    <div className="mt-5 text-center">
      <Link href="/admin/login" className="text-sm text-indigo-300 hover:text-indigo-200">
        {t("loginBack")}
      </Link>
    </div>
  );

  if (!tokenChecked) {
    return <AdminAuthCard title={t("resetTitle")}>{null}</AdminAuthCard>;
  }

  if (done) {
    return (
      <AdminAuthCard title={t("resetTitle")}>
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {t("resetSuccess")}
        </p>
        {loginLink}
      </AdminAuthCard>
    );
  }

  if (!token) {
    return (
      <AdminAuthCard title={t("resetTitle")}>
        <p className="text-sm text-rose-300">{t("resetMissingToken")}</p>
        <div className="mt-4 text-center">
          <Link href="/admin/forgot-password" className="text-sm text-indigo-300 hover:text-indigo-200">
            {t("forgotLink")}
          </Link>
        </div>
      </AdminAuthCard>
    );
  }

  return (
    <AdminAuthCard title={t("resetTitle")} subtitle={t("resetSubtitle")}>
      <form onSubmit={handleSubmit} className="space-y-5">
        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        <div>
          <label htmlFor="reset-password" className="mb-2 block text-sm font-medium text-slate-300">
            {t("resetNewPassword")}
          </label>
          <input
            id="reset-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={INPUT_CLASS}
            autoComplete="new-password"
            minLength={12}
            required
          />
          <p className="mt-1 text-xs text-slate-500">{t("resetPasswordHint")}</p>
        </div>
        <div>
          <label htmlFor="reset-confirm" className="mb-2 block text-sm font-medium text-slate-300">
            {t("resetConfirmPassword")}
          </label>
          <input
            id="reset-confirm"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={INPUT_CLASS}
            autoComplete="new-password"
            required
          />
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? t("tfaWorking") : t("resetSubmit")}
        </button>
      </form>
      {loginLink}
    </AdminAuthCard>
  );
}
