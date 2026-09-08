import { withBasePath } from "../lib/basePath";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">ไม่พบหน้านี้</h1>
      <p className="mt-2 text-sm text-slate-600">ลิงก์อาจไม่ถูกต้องหรือหน้านี้ถูกย้ายแล้ว</p>
      <a href={withBasePath("/")} className="mt-6 text-sm font-semibold text-indigo-600 hover:text-indigo-500">
        กลับหน้าแรก
      </a>
    </main>
  );
}
