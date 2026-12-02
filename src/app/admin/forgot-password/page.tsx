import type { Metadata } from "next";
import { AdminForgotPasswordForm } from "../../../components/admin/AdminForgotPasswordForm";

export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function AdminForgotPasswordPage() {
  return <AdminForgotPasswordForm />;
}
