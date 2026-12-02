"use client";

import Link from "next/link";
import { ReactNode, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { apiFetch } from "../../lib/apiFetch";
import { getBasePath } from "../../lib/basePath";

const NAV_ITEMS = [
  { href: "/admin/contacts", key: "contacts" as const },
  { href: "/admin/settings", key: "settings" as const },
  { href: "/admin/security", key: "security" as const },
];

interface AdminShellProps {
  children: ReactNode;
}

export function AdminShell({ children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const otherLocale = locale === "th" ? "en" : "th";
  const otherLanguage = locale === "th" ? tCommon("english") : tCommon("thai");

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await apiFetch("/api/admin/logout", { method: "POST", credentials: "include" });
      router.replace("/admin/login");
      router.refresh();
    } catch {
      setIsLoggingOut(false);
    }
  }

  function switchLanguage() {
    document.cookie = `NEXT_LOCALE=${otherLocale}; Path=${getBasePath() || "/"}; Max-Age=31536000; SameSite=Lax`;
    router.refresh();
  }

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-200 px-5 py-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">KT Develop</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-slate-900">{t("title")}</p>
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {t(item.key)}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={switchLanguage}
            className="w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            title={t("switchLanguage")}
          >
            {otherLanguage}
          </button>
          <Link
            href="/"
            className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            {t("viewWebsite")}
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoggingOut ? t("loggingOut") : t("logout")}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-600">{t("title")}</p>
              <p className="text-sm font-semibold text-slate-900">KT Develop</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={switchLanguage}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                title={t("switchLanguage")}
              >
                {otherLanguage}
              </button>
              <Link href="/" className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                {t("website")}
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={isLoggingOut}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {isLoggingOut ? "..." : t("logout")}
              </button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t(item.key)}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
