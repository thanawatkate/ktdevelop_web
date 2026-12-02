import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AdminAuthGate } from "../../../components/admin/AdminAuthGate";
import { AdminShell } from "../../../components/admin/AdminShell";
import { requireAdminSession } from "../../../core/security/adminSession";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const initialAuthorized = (await requireAdminSession()) !== null;

  if (!initialAuthorized) {
    redirect("/admin/login");
  }

  return (
    <AdminAuthGate initialAuthorized={initialAuthorized}>
      <AdminShell>{children}</AdminShell>
    </AdminAuthGate>
  );
}
