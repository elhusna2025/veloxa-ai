'use client';

import { useEffect } from 'react';

export default function VeloxaRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('veloxa_route_error', { digest: error.digest || null });
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center bg-[#f6f7f9] p-6 text-neutral-900">
      <div
        role="alert"
        className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 shadow-sm"
      >
        <p className="text-sm font-medium text-[#a92e5d]">Veloxa AI</p>
        <h1 className="mt-2 text-xl font-semibold text-neutral-900">
          Layar sedang mengalami gangguan
        </h1>
        <p className="mt-2 text-base leading-relaxed text-neutral-600">
          Data tersimpan tetap aman. Muat ulang bagian ini untuk melanjutkan pekerjaan Anda.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="veloxa-button-primary"
          >
            Muat ulang layar
          </button>
          <a href="/" className="veloxa-button-secondary">
            Kembali ke Beranda
          </a>
        </div>
      </div>
    </main>
  );
}
