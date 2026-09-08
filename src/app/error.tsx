"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">เกิดข้อผิดพลาด</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">ไม่สามารถแสดงหน้านี้ได้ กรุณาลองใหม่อีกครั้ง</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
      >
        ลองใหม่
      </button>
    </main>
  );
}
