import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { AdminSettingsPanel } from "../../../../components/admin/AdminSettingsPanel";
import { resolveAdminLocale } from "../../../../lib/adminLocale";

export async function generateMetadata() {
  const locale = resolveAdminLocale((await cookies()).get("NEXT_LOCALE")?.value);
  const t = await getTranslations({ locale, namespace: "admin" });
  return { title: t("settingsTitle") };
}

export default function AdminSettingsPage() {
  return <AdminSettingsPanel />;
}
