import { useState } from 'react';
import { cafeFilm, cafeLabels, cafeDefaults, simulate } from '@/lib/cinematic/cafe';
import type { Film } from '@/lib/cinematic/director';
export function CinematicCafe({ format, apply }: { format: Film['format']; apply: (film: Film) => void }) {
  const [data, setData] = useState(cafeDefaults);
  let result: ReturnType<typeof simulate> | undefined;
  try {
    result = simulate(data);
  } catch {}
  return (
    <details className="border-t pt-2">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Simulasi usaha · Kedai kopi</summary>
      <p className="mb-3 text-sm text-neutral-600">
        Contoh fiksi. Masukkan biaya dan harga dalam ribu rupiah. Angka 25 berarti Rp25.000.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(data) as (keyof typeof data)[]).map((k) => (
          <label key={k} className="block min-w-0 space-y-1 text-sm">
            {cafeLabels[k]}
            <input
              type="number"
              min={k === 'price' ? 1 : 0}
              max={10000}
              step={1}
              className="block min-h-11 w-full min-w-0 rounded-lg border px-3 text-base"
              value={Number.isFinite(data[k]) ? data[k] : ''}
              onChange={(e) => setData({ ...data, [k]: e.target.valueAsNumber })}
            />
          </label>
        ))}
      </div>
      <p role="status" className="my-3 rounded-lg bg-[#faf2f5] p-3 text-sm text-[#682943]">
        {result
          ? (result.threshold === null
              ? 'Margin per cangkir tidak positif.'
              : 'Minimum untuk menutup biaya tetap · ' + result.threshold + ' cangkir/hari') +
            ' · ' +
            (result.net < 0 ? 'Rugi' : 'Hasil') +
            ' sebelum pajak Rp' +
            (Math.abs(result.net) * 1000).toLocaleString('id-ID') +
            '/hari'
          : 'Isi semua angka bulat 0–10.000 dengan harga jual positif.'}
      </p>
      <button
        type="button"
        className="veloxa-button-secondary min-h-11"
        disabled={!result}
        onClick={() => apply(cafeFilm(data, format))}
      >
        Ganti isi editor dengan simulasi
      </button>
    </details>
  );
}
