import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminSecurityPanel } from "../../../../components/admin/AdminSecurityPanel";
import { requireAdminSession } from "../../../../core/security/adminSession";
import { resolveAdminLocale } from "../../../../lib/adminLocale";

export async function generateMetadata() {
  const locale = resolveAdminLocale((await cookies()).get("NEXT_LOCALE")?.value);
  const t = await getTranslations({ locale, namespace: "admin" });
  return { title: t("securityTitle") };
}

export default async function AdminSecurityPage() {
  const session = await requireAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  return <AdminSecurityPanel initialEnabled={Boolean(session.user.totp_enabled)} />;
}
