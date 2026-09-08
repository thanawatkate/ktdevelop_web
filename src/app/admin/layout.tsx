import type { Metadata } from "next";
import { ReactNode } from "react";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import th from "../../../messages/th.json";
import en from "../../../messages/en.json";
import { resolveAdminLocale } from "../../lib/adminLocale";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const locale = resolveAdminLocale((await cookies()).get("NEXT_LOCALE")?.value);
  const messages = locale === "en" ? en : th;

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}
