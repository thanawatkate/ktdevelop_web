import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { AdminContactManager } from "../../../../components/admin/AdminContactManager";
import { resolveAdminLocale } from "../../../../lib/adminLocale";

export async function generateMetadata() {
  const locale = resolveAdminLocale((await cookies()).get("NEXT_LOCALE")?.value);
  const t = await getTranslations({ locale, namespace: "admin" });
  return { title: t("contactsTitle") };
}

export default async function AdminContactsPage() {
  const locale = resolveAdminLocale((await cookies()).get("NEXT_LOCALE")?.value);
  const t = await getTranslations({ locale, namespace: "admin" });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t("contactsTitle")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("contactsSubtitle")}</p>
      </div>
      <AdminContactManager />
    </div>
  );
}
