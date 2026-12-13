'use client';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Clapperboard, Download, Save, ChevronUp, ChevronDown, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { VeloxaSelect } from './VeloxaSelect';
import { CinematicCafe } from './CinematicCafe';
import { CinematicPreview } from './CinematicPreview';
import { veloxaApi } from '@/lib/veloxa-api-client';
import {
  direct,
  formats,
  styles,
  actions,
  places,
  moods,
  props,
  genres,
  castLooks,
  stamp,
  describe,
  example,
  filmSchema,
  fromText,
  duration,
  issues,
  type Film,
  type Scene,
} from '@/lib/cinematic/director';
import type { YouTubeProduction } from '@/lib/youtube-production';

const panel = 'veloxa-panel min-w-0 space-y-4 p-4 sm:p-6';
const secondary =
  'veloxa-button-secondary inline-flex min-h-11 items-center justify-center gap-2 disabled:opacity-50';
const primary = 'veloxa-button-primary inline-flex min-h-11 items-center justify-center gap-2 disabled:opacity-50';
const field = 'block min-h-11 w-full min-w-0 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-base';
function Choice<T extends string>({
  name,
  value,
  options,
  set,
}: {
  name: string;
  value: T;
  options: Record<T, string>;
  set: (v: T) => void;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <span className="text-sm font-medium">{name}</span>
      <VeloxaSelect aria-label={name} value={value} onValueChange={(v) => set(v as T)}>
        {Object.entries<string>(options).map(([key, label]) => (
          <option value={key} key={key}>
            {label}
          </option>
        ))}
      </VeloxaSelect>
    </div>
  );
}
const fmt = Object.fromEntries(Object.entries(formats).map(([key, [name]]) => [key, name])) as Record<
  Film['format'],
  string
>;
type Props = {
  uid: string;
  workspaceId: string;
  businessId: string;
  businessName: string;
  ready: boolean;
  onBusyChange: (b: boolean) => void;
  onDirtyChange: (b: boolean) => void;
};
type Suggestion = { film: Film; model: string; usage: { usd: number | null; input: number; output: number } };
type Picker = Window & {
  showSaveFilePicker?: (o: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
};
const msg = (error: unknown) => (error instanceof Error ? error.message : 'Periksa kembali isian film.');
function numbersText(s: Scene) {
  return s.values.join(' ');
}
export default function CinematicStudio({
  uid,
  workspaceId,
  businessId,
  businessName,
  ready,
  onBusyChange,
  onDirtyChange,
}: Props) {
  const key = JSON.stringify(['veloxa-cinematic-v1', uid, workspaceId, businessId]);
  const [film, setFilm] = useState(example),
    [saved, setSaved] = useState<Film | null>(null);
  const [selected, select] = useState(0),
    [error, setError] = useState(''),
    [note, setNote] = useState('');
  const [source, setSource] = useState<'text' | 'idea' | 'archive'>('text'),
    [raw, setRaw] = useState(''),
    [lang, setLang] = useState<'en' | 'id'>('en');
  const [proposal, setProposal] = useState<Suggestion | null>(null),
    [jobs, setJobs] = useState<YouTubeProduction[]>([]);
  const [busy, setBusy] = useState(''),
    [progress, setProgress] = useState(0),
    [url, setUrl] = useState('');
  const [values, setValues] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const controller = useRef<AbortController | null>(null),
    list = useRef<HTMLDivElement>(null);
  const cuts = useMemo(() => direct(film), [film]),
    total = duration(film),
    cut = cuts[selected],
    s = film.scenes[selected];
  const invalid = cuts.findIndex((c) => issues(c).length);
  const dirty =
    JSON.stringify(film) !== JSON.stringify(saved ?? example()) || Boolean(raw || proposal || values !== null);
  useEffect(() => {
    try {
      const item = localStorage.getItem(key);
      if (item) {
        const draft = filmSchema.parse(JSON.parse(item));
        setFilm(draft);
        setSaved(draft);
      }
    } catch {
      setError('Draf perangkat tidak dapat dibuka. Contoh dimuat.');
    } finally {
      setLoaded(true);
    }
    return () => controller.current?.abort();
  }, [key]);
  useEffect(() => {
    onBusyChange(Boolean(busy));
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    const row = list.current?.children[selected] as HTMLElement | undefined;
    if (row && list.current) list.current.scrollTop = row.offsetTop - 52;
  }, [selected]);
  function update(patch: Partial<Film>, index = selected) {
    setNote('');
    setError('');
    setUrl('');
    setFilm({ ...film, ...patch });
    select(index);
    setProposal(null);
  }
  function scene(patch: Partial<Scene>) {
    update({ scenes: film.scenes.map((item, i) => (i === selected ? { ...item, ...patch } : item)) });
  }
  function choose(i: number) {
    select(i);
    setValues(null);
  }
  function replace(next: Film) {
    update(next, 0);
    setValues(null);
    setRaw('');
  }
  function changeOrder(offset: number) {
    const items = [...film.scenes];
    items.splice(selected, 1);
    items.splice(selected + offset, 0, s);
    update({ scenes: items }, selected + offset);
  }
  function save() {
    try {
      filmSchema.parse(film);
      localStorage.setItem(key, JSON.stringify(film));
      setSaved(film);
      setNote('Draf tersimpan di perangkat ini.');
      setError('');
    } catch {
      setError('Draf belum tersimpan. Periksa isian dan ruang penyimpanan peramban.');
    }
  }
  function applyScript(script: string, title: string) {
    try {
      replace({ ...film, title: title.slice(0, 90), style: 'auto', scenes: fromText(script) });
    } catch (e) {
      setError(msg(e));
    }
  }
  async function request(kind: 'idea' | 'archive') {
    if (controller.current) return;
    const abort = (controller.current = new AbortController());
    setBusy(kind === 'idea' ? 'AI sedang menyusun 10 adegan…' : 'Memuat naskah…');
    setError('');
    setNote('');
    try {
      if (kind === 'archive') {
        const result = await veloxaApi<{ productions: YouTubeProduction[] }>(
          '/api/veloxa/youtube/productions/?' + new URLSearchParams({ workspaceId, businessId }),
          { signal: abort.signal, redirect: 'error' },
        );
        const items = result.productions.filter((j) => j.filmPlan || j.blocks?.length);
        setJobs(items);
        if (!items.length) setNote('Belum ada naskah di produksi terbaru bisnis ini.');
      } else {
        const result = await veloxaApi<Suggestion>('/api/veloxa/cinematic/', {
          method: 'POST',
          signal: abort.signal,
          redirect: 'error',
          body: JSON.stringify({
            workspaceId,
            businessId,
            idea: raw,
            genre: film.genre,
            format: film.format,
            language: lang,
          }),
        });
        setProposal({ ...result, film: filmSchema.parse(result.film) });
      }
    } catch (e) {
      setError(msg(e));
    } finally {
      controller.current = null;
      setBusy('');
    }
  }
  const name = (film.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Film') + '-' + film.format + '.mp4';
  async function render() {
    if (controller.current) return;
    const abort = (controller.current = new AbortController());
    setProgress(0);
    setNote('');
    setError('');
    setBusy('Menyiapkan ekspor…');
    try {
      const picker = (window as Picker).showSaveFilePicker;
      if (total > 300 && !picker)
        throw Error('Untuk film di atas 5 menit, gunakan Chrome desktop dengan izin menyimpan berkas.');
      const file =
        total > 300
          ? await picker!.call(window, {
              suggestedName: name,
              types: [{ description: 'Video MP4', accept: { 'video/mp4': ['.mp4'] } }],
            })
          : undefined;
      const { encode } = await import('@/lib/cinematic/export');
      setBusy('Mengekspor MP4…');
      const blob = await encode(film, abort.signal, setProgress, file);
      setUrl(blob ? URL.createObjectURL(blob) : '');
      setNote(blob ? 'Film siap diunduh.' : 'MP4 tersimpan di berkas pilihan Anda.');
    } catch (e) {
      if (abort.signal.aborted || (e instanceof Error && e.name === 'AbortError')) setNote('Ekspor dibatalkan.');
      else setError(msg(e));
    } finally {
      setBusy('');
      controller.current = null;
    }
  }
  const disabled = !!busy || !ready || !loaded;
  const mainProblem = !film.title.trim()
    ? 'Isi judul film.'
    : invalid >= 0
      ? 'Adegan ' + (invalid + 1) + ' · ' + issues(cuts[invalid])[0]
      : total > 7200
        ? 'Maksimal 120 menit per ekspor.'
        : '';
  const numberError =
    values !== null &&
    !!values.trim() &&
    (values.trim().split(/\s+/).length > 8 ||
      values
        .trim()
        .split(/\s+/)
        .some((v) => !/^-?\d+(?:\.\d+)?$/.test(v) || Math.abs(Number(v)) > 1e9));
  const timelineDisabled = numberError || disabled;
  const mood = cut.mood;

  return (
    <div className="min-w-0 space-y-5" dir="ltr">
      <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="break-words text-sm font-medium text-[#a92e5d]">{businessName}</p>
            <h2 className="text-2xl font-semibold tracking-tight">Studio Sinematik</h2>
            <p className="text-sm text-neutral-600">
              Animasi, teks dan musik stereo tanpa narator. Ekspor di perangkat Anda.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={secondary}
              disabled={disabled || !!raw || !!proposal || numberError}
              onClick={save}
            >
              <Save size={17} />
              Simpan draf
            </button>
            <button
              type="button"
              className={primary}
              onClick={render}
              disabled={disabled || !!mainProblem || numberError || !!proposal || !!raw}
            >
              <Download size={17} />
              Ekspor MP4
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-neutral-600">
            {dirty
              ? 'Perubahan belum disimpan'
              : saved
                ? 'Draf perangkat · satu per bisnis'
                : 'Contoh fiksi · The Last Cup'}
          </p>
          {dirty && (
            <button
              type="button"
              disabled={disabled}
              className="min-h-11 text-[#8a254e] underline"
              onClick={() => replace(saved ?? example())}
            >
              Batalkan perubahan
            </button>
          )}
        </div>
        {busy && (
          <div role="status" className="space-y-2">
            <p>{busy}</p>
            {busy.startsWith('Mengekspor') && (
              <>
                <progress
                  className="w-full accent-[#a92e5d]"
                  value={progress}
                  max="1"
                  aria-label="Progres ekspor"
                />
                <p>
                  {Math.floor(progress * 100)}% · Adegan{' '}
                  {1 +
                    Math.max(
                      0,
                      cuts.findLastIndex((row) => row.start <= total * progress),
                    )}{' '}
                  dari {cuts.length} · Biarkan tab ini terbuka.
                </p>
                <button type="button" className={secondary} onClick={() => controller.current?.abort()}>
                  Batalkan ekspor
                </button>
              </>
            )}
          </div>
        )}
        {note && (
          <p role="status" className="text-sm font-medium text-[#682943]">
            {note}
          </p>
        )}
        {url && (
          <a className={primary} href={url} download={name}>
            Unduh {name}
          </a>
        )}
        {error && (
          <p role="alert" className="break-words text-red-800">
            {error}
          </p>
        )}
        {mainProblem && (
          <p role="alert" className="text-amber-900">
            {mainProblem}{' '}
            {invalid >= 0 && (
              <button
                type="button"
                className="min-h-11 underline"
                disabled={timelineDisabled}
                onClick={() => choose(invalid)}
              >
                Periksa adegan
              </button>
            )}
          </p>
        )}
        <fieldset disabled={disabled || !!proposal || numberError} className="grid min-w-0 gap-4 md:grid-cols-3">
          <Choice name="Tujuan & ukuran" value={film.format} options={fmt} set={(format) => update({ format })} />
          <Choice name="Kategori cerita" value={film.genre} options={genres} set={(genre) => update({ genre })} />
          <Choice
            name="Gaya untuk adegan otomatis"
            value={film.style}
            options={styles}
            set={(style) => update({ style })}
          />
        </fieldset>
        <details className="border-t pt-2">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            Mulai dari ide, naskah atau produksi tersimpan
          </summary>
          <fieldset disabled={disabled || !!proposal || numberError} className="min-w-0 space-y-3 py-2">
            <div className="grid gap-2 sm:grid-cols-3">
              {(['text', 'idea', 'archive'] as const).map((v, i) => (
                <button
                  type="button"
                  aria-pressed={source === v}
                  key={v}
                  onClick={() => {
                    setSource(v);
                    setNote('');
                    setError('');
                  }}
                  className={secondary + (v === source ? ' bg-[#faf2f5] text-[#682943]' : '')}
                >
                  {['Tempel naskah', 'Ide dengan AI', 'YouTube Studio'][i]}
                </button>
              ))}
            </div>
            {source === 'archive' ? (
              <>
                <button type="button" className={secondary} onClick={() => request('archive')}>
                  Cari naskah terbaru
                </button>
                {jobs.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    className={secondary + ' w-full break-words'}
                    onClick={() =>
                      applyScript(
                        job.filmPlan?.shots.map((s) => s.caption).join('\n') ||
                          job.blocks.flatMap((b) => b.scenes.map((s) => s.narration)).join('\n'),
                        job.outline?.title ?? job.settings.topic,
                      )
                    }
                  >
                    Salin teks · {job.outline?.title ?? job.settings.topic}
                  </button>
                ))}
              </>
            ) : (
              <>
                <label className="block space-y-2">
                  <span className="text-sm font-medium">
                    {source === 'idea'
                      ? 'Ide cerita · film 60 detik'
                      : 'Naskah · satu adegan per baris, teks panjang dibagi otomatis'}
                  </span>
                  <textarea
                    className={field}
                    rows={5}
                    maxLength={source === 'idea' ? 4000 : 240000}
                    value={raw}
                    onChange={(e) => setRaw(e.target.value)}
                  />
                </label>
                {source === 'idea' && (
                  <Choice
                    name="Bahasa film"
                    value={lang}
                    options={{ en: 'Inggris', id: 'Indonesia' }}
                    set={(v) => setLang(v)}
                  />
                )}
                <button
                  type="button"
                  className={secondary}
                  disabled={
                    raw.trim().length < (source === 'idea' ? 8 : 1) || (source === 'idea' && raw.length > 4000)
                  }
                  onClick={() => (source === 'idea' ? request('idea') : applyScript(raw, raw.trim().split('\n')[0]))}
                >
                  {source === 'idea' ? 'Minta usulan AI' : 'Gunakan naskah'}
                </button>
                {raw && (
                  <button type="button" className="mx-3 min-h-11 text-sm underline" onClick={() => setRaw('')}>
                    Kosongkan isian
                  </button>
                )}
              </>
            )}
            <p className="text-sm text-neutral-600">
              {source === 'idea'
                ? 'Satu permintaan memakai kuota bantuan AI. Usulan perlu diterapkan terlebih dahulu.'
                : 'Pemilihan visual otomatis mengikuti kata dan angka di teks. Periksa hasil sebelum ekspor.'}{' '}
              Menggunakan naskah baru mengganti isi editor. Draf perangkat tetap ada sampai Anda menyimpan lagi.
            </p>
            <button type="button" className={secondary} onClick={() => replace(example())}>
              Muat contoh The Last Cup
            </button>
          </fieldset>
          {proposal && (
            <div className="space-y-3 rounded-lg bg-[#faf2f5] p-4">
              <h3 className="font-semibold">Usulan AI · {proposal.film.title}</h3>
              <p className="text-sm">
                {proposal.model} ·{' '}
                {proposal.usage.usd === null
                  ? 'Tarif belum tersedia'
                  : 'Estimasi US$' + proposal.usage.usd.toFixed(6)}
              </p>
              {direct(proposal.film).map((row) => (
                <p key={row.index}>
                  {row.index + 1}. {row.text}{' '}
                  <span className="text-sm text-neutral-600">· {styles[row.style]}</span>
                </p>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} onClick={() => replace(proposal.film)}>
                  Gunakan usulan
                </button>
                <button type="button" className={secondary} onClick={() => setProposal(null)}>
                  Abaikan
                </button>
              </div>
            </div>
          )}
        </details>
        <fieldset disabled={disabled || !!proposal || numberError}>
          <CinematicCafe key={key} apply={replace} format={film.format} />
        </fieldset>
      </section>
      <fieldset
        disabled={disabled || !!proposal}
        className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(330px,1fr)]"
      >
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-lg font-semibold">
              <Clapperboard size={20} />
              Pratinjau film
            </h3>
            <span className="text-sm text-neutral-600">
              {stamp(total)} · {cuts.length} adegan · {formats[film.format].slice(1).join(' × ')}
            </span>
          </div>
          <CinematicPreview film={film} cuts={cuts} selected={selected} disabled={disabled || !!proposal} />
          <div
            ref={list}
            className="relative max-h-72 divide-y overflow-y-auto border-y"
            aria-label="Urutan adegan"
          >
            {cuts.map((row, i) => (
              <button
                type="button"
                disabled={numberError}
                className={
                  'grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-3 px-3 py-3 text-left ' +
                  (selected === i ? 'bg-[#faf2f5] text-[#682943]' : '')
                }
                key={i}
                aria-pressed={selected === i}
                onClick={() => choose(i)}
              >
                <span className="pt-0.5 text-sm tabular-nums text-[#942752]">{stamp(row.start)}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {styles[row.style]}
                    {issues(row).length > 0 && <TriangleAlert size={16} aria-label="Periksa adegan" />}
                  </span>
                  <span className="block truncate text-sm">{row.text}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={timelineDisabled || cuts.length >= 1800}
              className={secondary}
              onClick={() => {
                const items = [...film.scenes];
                items.splice(selected + 1, 0, describe(''));
                update({ scenes: items }, selected + 1);
              }}
            >
              <Plus size={17} />
              Adegan
            </button>
            <button
              type="button"
              aria-label="Naikkan adegan"
              className={secondary}
              disabled={timelineDisabled || !selected}
              onClick={() => changeOrder(-1)}
            >
              <ChevronUp size={17} />
            </button>
            <button
              type="button"
              aria-label="Turunkan adegan"
              className={secondary}
              disabled={timelineDisabled || selected === cuts.length - 1}
              onClick={() => changeOrder(1)}
            >
              <ChevronDown size={17} />
            </button>
            <button
              type="button"
              aria-label="Hapus adegan"
              className={secondary}
              disabled={timelineDisabled || cuts.length === 1}
              onClick={() =>
                update(
                  { scenes: film.scenes.filter((_, i) => i !== selected) },
                  Math.min(selected, cuts.length - 2),
                )
              }
            >
              <Trash2 size={17} />
            </button>
          </div>
        </section>
        <section className={panel}>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Judul film</span>
            <input
              className={field}
              maxLength={90}
              value={film.title}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <h3 className="border-t pt-4 text-lg font-semibold">
            Adegan {selected + 1} · {stamp(cut.start)} – {stamp(cut.start + cut.seconds)}
          </h3>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Teks film</span>
            <textarea
              rows={3}
              maxLength={160}
              className={field}
              value={s.text}
              onChange={(e) => {
                const text = e.target.value;
                const old = describe(s.text),
                  inferred = describe(text);
                scene({
                  text,
                  ...(s.style === 'auto'
                    ? {
                        action: s.action === old.action ? inferred.action : s.action,
                        prop: s.prop === old.prop ? inferred.prop : s.prop,
                        mood: s.mood === old.mood ? inferred.mood : s.mood,
                        place: s.place === old.place ? inferred.place : s.place,
                        values: numbersText(s) === numbersText(old) ? inferred.values : s.values,
                      }
                    : {}),
                });
              }}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Durasi · {s.seconds} detik</span>
            <input
              className="block h-11 w-full accent-[#a92e5d]"
              type="range"
              min="3"
              max="24"
              value={s.seconds}
              onChange={(e) => scene({ seconds: +e.target.value })}
            />
          </label>
          <Choice
            name="Visual adegan"
            options={{ ...styles, auto: 'Ikuti gaya film' }}
            value={s.style}
            set={(style) => scene({ style })}
          />
          <p className="text-sm text-[#87284d]">
            {s.style === 'auto' ? 'Pilihan otomatis' : 'Pilihan adegan'} · {styles[cut.style]}
          </p>
          <Choice name="Emosi & musik" value={mood} options={moods} set={(mood) => scene({ mood })} />
          {cut.style === 'acting' && (
            <Choice name="Gerakan" value={s.action} options={actions} set={(action) => scene({ action })} />
          )}
          {['product', 'acting'].includes(cut.style) && (
            <Choice name="Benda" value={s.prop} options={props} set={(prop) => scene({ prop })} />
          )}
          {['shop', 'acting', 'rain'].includes(cut.style) && (
            <Choice name="Lokasi" value={s.place} options={places} set={(place) => scene({ place })} />
          )}
          {['city', 'map', 'shop', 'type', 'board', 'paper', 'product', 'graph', 'info', 'time'].includes(
            cut.style,
          ) && (
            <label className="block space-y-1">
              <span className="text-sm font-medium">
                {cut.style === 'map' ? 'Asal rute' : cut.style === 'shop' ? 'Papan nama' : 'Teks utama visual'}
              </span>
              <input
                className={field}
                value={s.headline}
                maxLength={46}
                onChange={(e) => scene({ headline: e.target.value })}
              />
            </label>
          )}
          {['city', 'map', 'type', 'board', 'paper', 'graph', 'info', 'time'].includes(cut.style) && (
            <label className="block space-y-1">
              <span className="text-sm font-medium">
                {cut.style === 'map' ? 'Tujuan · peta ilustratif' : 'Keterangan visual'}
              </span>
              <input
                className={field}
                value={s.detail}
                maxLength={54}
                onChange={(e) => scene({ detail: e.target.value })}
              />
            </label>
          )}
          {(['graph', 'info', 'time'].includes(cut.style) || numberError) && (
            <label className="block space-y-1">
              <span className="text-sm font-medium">Angka · pisahkan dengan spasi, desimal pakai titik</span>
              <input
                className={field}
                value={values ?? numbersText(s)}
                onChange={(e) => {
                  const v = e.target.value;
                  setValues(v);
                  if (
                    v.trim().split(/\s+/).length <= 8 &&
                    v
                      .trim()
                      .split(/\s+/)
                      .every((n) => Number.isFinite(+n) && Math.abs(+n) <= 1e9)
                  )
                    scene({ values: v.trim() ? v.trim().split(/\s+/).map(Number) : [] });
                }}
                onBlur={() => {
                  if (!numberError) setValues(null);
                }}
              />
              {numberError && <span role="alert">Isi maksimal 8 angka hingga satu miliar.</span>}
            </label>
          )}
          {issues(cut).map((item) => (
            <p key={item} role="alert" className="text-sm text-amber-900">
              {item}
            </p>
          ))}
          <details className="border-t pt-2">
            <summary className="min-h-11 cursor-pointer py-3 font-medium">Penampilan kedua tokoh</summary>
            {(['lead', 'other'] as const).map((id, i) => (
              <div key={id} className="mb-4 space-y-2">
                <h4 className="font-semibold">{i ? 'Pendamping' : 'Tokoh utama'}</h4>
                <Choice
                  name="Rambut"
                  options={castLooks}
                  value={film[id].hair}
                  set={(hair) => update({ [id]: { ...film[id], hair } })}
                />
                <Choice
                  name="Warna kulit"
                  options={{ honey: 'Sawo matang', umber: 'Cokelat tua', peach: 'Persik' }}
                  value={film[id].skin}
                  set={(skin) => update({ [id]: { ...film[id], skin } })}
                />
                <Choice
                  name="Pakaian"
                  options={{ rust: 'Terakota', teal: 'Hijau laut', plum: 'Plum', navy: 'Biru tua' }}
                  value={film[id].coat}
                  set={(coat) => update({ [id]: { ...film[id], coat } })}
                />
              </div>
            ))}
          </details>
          <p className="text-sm text-neutral-600">
            Penampilan berlaku untuk semua adegan karakter 3D. Untuk ekspor di atas 5 menit, gunakan Chrome
            desktop. Ekspor tidak menerbitkan film.
          </p>
        </section>
      </fieldset>
    </div>
  );
}
