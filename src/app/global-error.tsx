"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="th">
      <body>
        <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
          <h1 className="text-2xl font-semibold">เกิดข้อผิดพลาด</h1>
          <button type="button" onClick={reset} className="mt-6 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white">
            ลองใหม่
          </button>
        </main>
      </body>
    </html>
  );
}
