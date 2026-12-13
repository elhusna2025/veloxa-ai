'use client';
import { useState } from 'react';
import { filmStyles, shotOptions, shotSeconds, type FilmPlan, type FilmStyle } from '@/lib/dawnwritten-story';
import { VeloxaSelect } from './VeloxaSelect';

const labels = {
  actor: 'Tokoh',
  place: 'Lokasi',
  camera: 'Kamera',
  action: 'Gerak',
  mood: 'Emosi & musik',
  prop: 'Benda',
};
const field = 'min-h-11 w-full min-w-0 rounded-lg border border-neutral-200 bg-white p-3 text-base';
export function DawnwrittenEditor({
  plan,
  style,
  busy,
  save,
  onDirty,
}: {
  plan: FilmPlan;
  style: FilmStyle;
  busy: boolean;
  save: (value: FilmPlan) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState(plan);
  const dirty = JSON.stringify(draft) !== JSON.stringify(plan);
  function update(value: FilmPlan) {
    setDraft(value);
    onDirty(JSON.stringify(value) !== JSON.stringify(plan));
  }
  return (
    <div className="space-y-4">
      <p className="text-sm font-medium">
        {filmStyles[style]} · {plan.lead.name} (utama) · {plan.partner.name} (pendamping)
      </p>
      <label className="block space-y-2">
        <span>Judul film</span>
        <input
          className={field}
          disabled={busy}
          maxLength={90}
          value={draft.title}
          onChange={(e) => update({ ...draft, title: e.target.value })}
        />
      </label>
      <label className="block space-y-2">
        <span>Sinopsis</span>
        <textarea
          rows={3}
          className={field}
          disabled={busy}
          maxLength={1800}
          value={draft.description}
          onChange={(e) => update({ ...draft, description: e.target.value })}
        />
      </label>
      <p className="text-sm text-neutral-600">
        Buka adegan untuk mengubah teks, gerakan, dan musik. Tokoh utama melakukan gerakan saat tampil berdua.
      </p>
      <div className="divide-y border-y">
        {draft.shots.map((s, i) => {
          function change(patch: Partial<typeof s>) {
            update({ ...draft, shots: draft.shots.map((item, j) => (j === i ? { ...item, ...patch } : item)) });
          }
          return (
            <details key={i}>
              <summary className="min-h-11 cursor-pointer break-words py-3 font-medium">
                <span className="mr-3 tabular-nums text-[#942752]">
                  00:{String(i * shotSeconds).padStart(2, '0')}
                </span>
                {s.caption || shotOptions.action[s.action]}
              </summary>
              <div className="space-y-3 pb-5">
                <label className="block space-y-2">
                  <span>Teks di layar (opsional)</span>
                  <textarea
                    rows={2}
                    disabled={busy}
                    maxLength={64}
                    className={field}
                    value={s.caption}
                    onChange={(e) => change({ caption: e.target.value })}
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => (
                    <div key={key} className="min-w-0 space-y-1">
                      <span className="text-sm font-medium">{labels[key]}</span>
                      <VeloxaSelect
                        disabled={busy}
                        aria-label={labels[key] + ' adegan ' + (i + 1)}
                        value={s[key]}
                        onValueChange={(value) => change({ [key]: value })}
                      >
                        {Object.entries(shotOptions[key]).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </VeloxaSelect>
                    </div>
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </div>
      <p role="status" className="text-sm">
        {dirty ? 'Perubahan belum disimpan. Simpan atau batalkan sebelum produksi.' : 'Rencana adegan tersimpan.'}
      </p>
      {dirty && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy || !draft.title.trim() || !draft.description.trim()}
            className="veloxa-button-primary min-h-11 disabled:opacity-50"
            onClick={() => save(draft)}
          >
            Simpan adegan
          </button>
          <button
            type="button"
            disabled={busy}
            className="veloxa-button-secondary min-h-11"
            onClick={() => update(plan)}
          >
            Batalkan perubahan
          </button>
        </div>
      )}
    </div>
  );
}
