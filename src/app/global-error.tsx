'use client';

export default function VeloxaGlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body className="veloxa-app-ui grid min-h-dvh place-items-center bg-[#f6f7f9] p-6 text-neutral-900 antialiased">
        <div
          role="alert"
          className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <p className="text-sm font-medium text-[#a92e5d]">Veloxa AI</p>
          <h1 className="mt-2 text-xl font-semibold text-neutral-900">
            Aplikasi perlu dimuat ulang
          </h1>
          <p className="mt-2 text-base leading-relaxed text-neutral-600">
            Terjadi gangguan tak terduga pada halaman. Silakan coba muat ulang.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-lg border border-neutral-900 bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white"
            >
              Coba lagi
            </button>
            <a
              href="/"
              className="rounded-lg border border-neutral-200 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700"
            >
              Beranda
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
