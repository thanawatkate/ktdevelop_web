import type { Metadata } from "next";
import { SetupScreen } from "../../components/setup/SetupScreen";
import { getSetupStatus } from "../../infrastructure/db/webSetup";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ติดตั้งระบบ",
  robots: { index: false, follow: false },
};

export default async function SetupPage() {
  const status = await getSetupStatus();
  return <SetupScreen status={status} />;
}
