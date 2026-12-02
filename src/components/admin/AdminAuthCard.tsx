import { ReactNode } from "react";

interface AdminAuthCardProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AdminAuthCard({ title, subtitle, children }: AdminAuthCardProps) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 px-4">
      <div className="relative w-full max-w-md">
        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
            {subtitle ? <p className="mt-1 text-sm text-slate-400">{subtitle}</p> : null}
          </div>
          {children}
        </div>
        <p className="mt-6 text-center text-xs text-slate-600">KT Develop &mdash; Admin Panel</p>
      </div>
    </div>
  );
}
