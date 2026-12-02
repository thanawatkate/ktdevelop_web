"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { apiFetch } from "../../lib/apiFetch";
import { AdminAuthCard } from "./AdminAuthCard";
import { apiErrorMessage } from "./apiErrorMessage";

const INPUT_CLASS =
  "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:bg-white/10";

export function AdminForgotPasswordForm() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await apiFetch("/api/admin/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale }),
      });
      if (response.status === 429) {
        setError(t("errCode_rate_limited"));
        return;
      }
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(apiErrorMessage(t, result, "genericError"));
        return;
      }
      setSent(true);
    } catch {
      setError(t("genericError"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AdminAuthCard title={t("forgotTitle")} subtitle={t("forgotSubtitle")}>
      {sent ? (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {t("forgotSent")}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <div>
            <label htmlFor="forgot-email" className="mb-2 block text-sm font-medium text-slate-300">
              {t("forgotEmail")}
            </label>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLASS}
              autoComplete="email"
              required
            />
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? t("forgotSending") : t("forgotSubmit")}
          </button>
        </form>
      )}
      <div className="mt-5 text-center">
        <Link href="/admin/login" className="text-sm text-indigo-300 hover:text-indigo-200">
          {t("loginBack")}
        </Link>
      </div>
    </AdminAuthCard>
  );
}
