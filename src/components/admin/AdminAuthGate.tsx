"use client";

import { ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";

interface AdminAuthGateProps {
  initialAuthorized: boolean;
  children: ReactNode;
}

export function AdminAuthGate({ initialAuthorized, children }: AdminAuthGateProps) {
  const router = useRouter();

  useEffect(() => {
    if (!initialAuthorized) {
      router.replace("/admin/login");
    }
  }, [initialAuthorized, router]);

  if (!initialAuthorized) {
    return null;
  }

  return <>{children}</>;
}
