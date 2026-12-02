import type { Metadata } from "next";
import { AdminResetPasswordForm } from "../../../components/admin/AdminResetPasswordForm";

export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function AdminResetPasswordPage() {
  return <AdminResetPasswordForm />;
}
