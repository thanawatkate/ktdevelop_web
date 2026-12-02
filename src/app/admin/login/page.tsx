import { redirect } from "next/navigation";
import { AdminLoginForm } from "../../../components/admin/AdminLoginForm";
import { requireAdminSession } from "../../../core/security/adminSession";

export default async function AdminLoginPage() {
  const isAuthorized = (await requireAdminSession()) !== null;

  if (isAuthorized) {
    redirect("/admin");
  }

  return <AdminLoginForm />;
}