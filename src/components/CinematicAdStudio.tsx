'use client';
import { useEffect, useRef, useState } from 'react';
import { MonitorPlay, Download, Save, Play, Square, Trash2 } from 'lucide-react';
import { VeloxaSelect } from './VeloxaSelect';
import { veloxaApi, signedVeloxaFetch } from '@/lib/veloxa-api-client';
import type { BrandProfile, BrandVaultAsset } from '@/lib/veloxa-types';
import {
  audit,
  bind,
  briefSchema,
  defaults,
  devices,
  genres,
  layout,
  lengths,
  platforms,
  scoped,
  shots,
  tones,
  timing,
  type Brief,
  type Copy,
  type Platform,
  type Scene,
} from '@/lib/cinematic-ads/plan';
import { crop, loadMedia, localDraft, photo, type Draft, type Still } from '@/lib/cinematic-ads/draft';
import { prepare, renderAd } from '@/lib/cinematic-ads/render';
import { sampleRate } from '@/lib/cinematic/music';
import { adMusic, defaultMusic, musicStyles } from '@/lib/cinematic-ads/music';
import { adPlayer } from '@/lib/cinematic-ads/visual';

type Props = {
  uid: string;
  brand: BrandProfile;
  businessId: string;
  assets: BrandVaultAsset[];
  ready: boolean;
  onBusyChange: (b: boolean) => void;
  onDirtyChange: (b: boolean) => void;
};
const panel = 'veloxa-panel min-w-0 space-y-4 p-4 sm:p-6';
const group = 'grid min-w-0 gap-4 md:grid-cols-2';
const controls = 'flex flex-wrap items-center gap-3';
const button = ' inline-flex items-center justify-center min-h-11 gap-2 disabled:opacity-50';
const primary = 'veloxa-button-primary' + button;
const secondary = 'veloxa-button-secondary' + button;
const field =
  'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base';
const help = 'text-sm leading-relaxed text-neutral-600';
const title = 'text-lg font-semibold';
const api = '/api/veloxa/cinematic-ads/';
function choose<T extends string>(
  label: string,
  value: T,
  options: Record<string, string>,
  set: (value: T) => void,
) {
  return (
    <div className="min-w-0 space-y-1">
      <span className="font-medium">{label}</span>
      <VeloxaSelect aria-label={label} value={value} onValueChange={(v) => set(v as T)}>
        {Object.entries<string>(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </VeloxaSelect>
    </div>
  );
}
function input(label: string, value: string, max: number, set: (v: string) => void, rows?: number) {
  const props = {
    value,
    maxLength: max,
    className: field,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(e.target.value),
  };
  return (
    <label className="block min-w-0 font-medium">
      {label}
      {rows ? <textarea {...props} rows={rows} /> : <input {...props} />}
    </label>
  );
}
function Picture({
  blob,
  alt,
  focus,
  change,
  edges,
}: {
  blob: Blob;
  alt: string;
  focus?: Still;
  change?: (v: Partial<Still>) => void;
  edges?: number[];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    photo(blob)
      .then((img) => {
        const c = canvas.current;
        if (!c || !live) return;
        const scale = Math.min(1, 780 / img.width, 450 / img.height);
        c.width = img.width * scale;
        c.height = img.height * scale;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        if (edges) {
          const [l, t, r, b] = edges;
          ctx.fillStyle = '#111827dd';
          ctx.beginPath();
          ctx.rect(0, 0, c.width, c.height);
          ctx.rect(
            (c.width * l) / 100,
            (c.height * t) / 100,
            (c.width * (100 - l - r)) / 100,
            (c.height * (100 - t - b)) / 100,
          );
          ctx.fill('evenodd');
        }
        if (focus) {
          ctx.beginPath();
          ctx.arc(focus.x * c.width, focus.y * c.height, 10, 0, Math.PI * 2);
          ctx.strokeStyle = '#ab124e';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'white';
          ctx.stroke();
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [blob, focus, edges]);
  return (
    <canvas
      ref={canvas}
      aria-label={alt}
      role="img"
      className={
        change
          ? 'mx-auto max-w-full cursor-crosshair rounded-lg'
          : 'mx-auto max-h-52 max-w-full rounded-lg object-contain'
      }
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        change?.({ x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height });
      }}
    />
  );
}
function start(brand: BrandProfile): Draft {
  const color = (v: string, other: string) => (/^#[\da-f]{6}$/i.test(v) ? v : other);
  return {
    brief: defaults(brand),
    screens: [],
    rows: [],
    color: color(brand.primaryColorHex, '#0757af'),
    accent: color(brand.accentColorHex, '#ffc14f'),
    speaker: 'Kore',
    tone: 'calm',
    music: defaultMusic,
    device: 'laptop',
    platform: 'youtube',
  };
}
type Result = { url: string; platform: Platform; duration: number; peakDb: number; count: number };
export default function CinematicAdStudio({
  uid,
  brand,
  businessId,
  assets,
  ready,
  onBusyChange,
  onDirtyChange,
}: Props) {
  const workspaceId = brand.workspaceId;
  const key = JSON.stringify([uid, workspaceId, businessId]);
  const [draft, set] = useState(() => start(brand)),
    [saved, save] = useState<Draft>();
  const [dirty, mark] = useState(false),
    [status, tell] = useState(''),
    [error, warn] = useState('');
  const [proposal, suggest] = useState<Scene[]>([]),
    [checked, approve] = useState(false);
  const [results, output] = useState<Result[]>([]),
    [busy, lock] = useState(false),
    [percent, progress] = useState(0);
  const [incoming, offer] = useState<Blob>(),
    [edges, trim] = useState([0, 0, 0, 0]);
  const [assetId, selectAsset] = useState('');
  // A saved ad without a music field was composed with the original film score.
  const music = draft.music ?? 'cinematic';
  const audio = useRef<AudioContext | null>(null);
  const [listening, listen] = useState(false);
  const [musicError, setMusicError] = useState('');
  const videos = useRef<HTMLDivElement>(null);
  const [preview, show] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null),
    urls = useRef<string[]>([]);
  const recorded = useRef<{ key: string; clips: string[] } | null>(null);
  const vault = scoped(assets, workspaceId, businessId);
  const b: Brief = { ...draft.brief, screens: draft.screens.map((s) => s.label) };
  const rows = draft.rows;
  const pass = briefSchema.safeParse(b).success && !!draft.logo && !incoming;
  const issues = rows.length ? audit(rows, b) : [];
  const enabled = pass && rows.length > 0 && !issues.length && !proposal.length;
  function stopMusic() {
    const context = audio.current;
    audio.current = null;
    if (context) void context.close();
    listen(false);
    setMusicError('');
  }
  async function sampleMusic() {
    if (audio.current) return stopMusic();
    videos.current?.querySelectorAll('video').forEach((v) => v.pause());
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      audio.current = context;
      listen(true);
      setMusicError('');
      await context.resume();
      if (audio.current !== context) return;
      const cuts = timing([{ kind: 'opener', screen: 0, line: '', headline: '' }], 15, []).map((r) => r.cut);
      const duration = 10;
      const tracks = adMusic(music, cuts, 0, duration);
      const buffer = context.createBuffer(2, tracks[0].length, sampleRate);
      tracks.forEach((samples, i) => buffer.copyToChannel(samples, i));
      const source = context.createBufferSource();
      source.buffer = buffer;
      const gain = context.createGain();
      const start = context.currentTime;
      gain.gain.setValueAtTime(0.55, start);
      gain.gain.setValueAtTime(0.55, start + duration - 0.45);
      gain.gain.linearRampToValueAtTime(0, start + duration);
      source.connect(gain).connect(context.destination);
      source.onended = () => {
        if (audio.current === context) stopMusic();
      };
      source.start(start);
    } catch {
      if (context && context !== audio.current) return;
      stopMusic();
      setMusicError('Musik belum bisa diputar. Periksa izin audio browser.');
    }
  }
  function clear() {
    stopMusic();
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
    output([]);
    show('');
  }
  function edit(change: Partial<Draft>) {
    set({ ...draft, ...change });
    mark(true);
    approve(false);
    suggest([]);
    tell('');
    warn('');
    clear();
  }
  function brief(change: Partial<Draft['brief']>) {
    edit({ brief: { ...draft.brief, ...change } });
  }
  function scene(index: number, change: Partial<Scene>) {
    edit({ rows: rows.map((r, i) => (i === index ? { ...r, ...change } : r)) });
  }
  useEffect(() => {
    onDirtyChange(dirty || !!incoming || !!proposal.length);
  }, [dirty, incoming, proposal, onDirtyChange]);
  useEffect(() => {
    if (error) area.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);
  useEffect(
    () => () => {
      abort.current?.abort();
      if (audio.current) void audio.current.close();
      audio.current = null;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      onBusyChange(false);
      onDirtyChange(false);
    },
    [onBusyChange, onDirtyChange],
  );
  useEffect(() => {
    let live = true;
    localDraft(key)
      .then((v) => {
        if (live && v) save(v);
      })
      .catch((e) => {
        if (live) warn(e.message);
      });
    return () => {
      live = false;
    };
  }, [key]);
  async function job(message: string, work: (signal: AbortSignal) => Promise<void>) {
    if (abort.current || !ready) return;
    stopMusic();
    const control = new AbortController();
    abort.current = control;
    lock(true);
    tell(message);
    warn('');
    progress(0);
    try {
      await work(control.signal);
    } catch (e) {
      tell('');
      warn(
        control.signal.aborted
          ? 'Proses dihentikan.'
          : e instanceof Error
            ? e.message
            : 'Proses belum selesai.',
      );
    } finally {
      lock(false);
      abort.current = null;
    }
  }
  function reset(d: Draft) {
    clear();
    set(d);
    suggest([]);
    approve(false);
    mark(false);
    offer(undefined);
    warn('');
    tell('');
  }
  function attach(logo: boolean, files?: File[]) {
    void job('Memeriksa gambar', async (signal) => {
      let blobs: Blob[] = files || [];
      if (!files) {
        const asset = vault.find((v) => v.id === assetId);
        if (!asset) throw Error('Pilih aset bisnis aktif.');
        const res = await signedVeloxaFetch(
          '/api/veloxa/media/preview/?' + new URLSearchParams({ workspaceId, assetId: asset.id }),
          { signal, redirect: 'error' },
        );
        if (!res.ok) throw Error('Aset tidak dapat dibuka.');
        blobs = [await res.blob()];
      }
      if (!blobs.length) return;
      const blob = blobs[0];
      await photo(blob);
      signal.throwIfAborted();
      if (logo) edit({ logo: blob });
      else {
        trim([0, 0, 0, 0]);
        offer(blob);
        approve(false);
        tell('Periksa area yang boleh tampil.');
      }
    });
  }
  function post<T>(body: object, signal: AbortSignal) {
    return veloxaApi<T>(api, {
      method: 'POST',
      signal,
      body: JSON.stringify({ workspaceId, businessId, ...body }),
    });
  }
  function propose() {
    void job('Menyusun usulan naskah', async (signal) => {
      const result = await post<{ scenes: Copy[] }>({ action: 'plan', brief: b }, signal);
      signal.throwIfAborted();
      suggest(bind(b, result.scenes));
      approve(false);
      tell('Usulan siap ditinjau. Draf Anda tetap utuh.');
    });
  }
  function play(i: number) {
    void job('Menyiapkan pratinjau', async (signal) => {
      const media = await loadMedia(draft);
      signal.throwIfAborted();
      const timeline = prepare(b, rows, null, draft.platform, false).rows;
      const c = canvas.current!;
      c.width = platforms[draft.platform][1] / 2;
      c.height = platforms[draft.platform][2] / 2;
      const draw = adPlayer(c.getContext('2d')!, timeline, b, media);
      const start = performance.now(),
        duration = timeline[i].cut.seconds;
      show(rows[i].headline);
      requestAnimationFrame(() => canvas.current?.scrollIntoView({ block: 'center' }));
      tell('Pratinjau tanpa suara · waktu sementara');
      while (true) {
        signal.throwIfAborted();
        const t = Math.min((performance.now() - start) / 1000, duration - 0.4);
        draw(i, t);
        progress(Math.round((t / duration) * 100));
        if (t >= duration - 0.4) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      tell('Pratinjau siap. Periksa area layar dan teks.');
    });
  }
  function produce(batch: boolean) {
    void job('Memeriksa naskah dan layar', async (signal) => {
      if (!enabled || !checked) return;
      requestAnimationFrame(() => area.current?.scrollIntoView({ block: 'center' }));
      const media = await loadMedia(draft);
      const targets = batch ? (Object.keys(platforms) as Platform[]) : [draft.platform];
      const c = document.createElement('canvas');
      for (const p of targets) {
        const timeline = prepare(b, rows, null, p, batch).rows;
        c.width = platforms[p][1];
        c.height = platforms[p][2];
        const draw = adPlayer(c.getContext('2d')!, timeline, b, media);
        timeline.forEach((r, i) => draw(i, r.cut.seconds * 0.6));
      }
      signal.throwIfAborted();
      let clips: string[] | null = null;
      if (draft.speaker !== 'none') {
        const body = {
          action: 'voice',
          voice: { speaker: draft.speaker, tone: draft.tone, language: b.language },
          lines: rows.map((r) => r.line),
        };
        const id = JSON.stringify(body);
        if (recorded.current?.key !== id) {
          tell('Merekam narasi dan mengukur jeda');
          const result = await post<{ clips: string[] }>(body, signal);
          signal.throwIfAborted();
          recorded.current = { key: id, clips: result.clips };
        }
        clips = recorded.current.clips;
      }
      targets.forEach((p) => prepare(b, rows, clips, p, batch));
      clear();
      const cache = new Map<string, Result>();
      for (const [i, p] of targets.entries()) {
        signal.throwIfAborted();
        const [name, w, h, d] = platforms[p],
          size = [w, h, batch ? Math.min(d, b.duration) : b.duration].join('-');
        let result = cache.get(size);
        if (!result) {
          const { blob, ...info } = await renderAd(
            b,
            rows,
            media,
            clips,
            p,
            batch,
            signal,
            (fraction, stage) => {
              progress(Math.floor((100 * (i + fraction)) / targets.length));
              tell(name + ' · ' + stage);
            },
            music,
          );
          signal.throwIfAborted();
          const url = URL.createObjectURL(blob);
          urls.current.push(url);
          result = { url, platform: p, ...info };
          cache.set(size, result);
        }
        const item = { ...result, platform: p };
        output((list) => [...list, item]);
      }
      progress(100);
      tell('Pemeriksaan teknis selesai. Unduh hasil sebelum berpindah halaman.');
    });
  }
  const choices = Object.fromEntries(
    Object.entries(platforms).map(([k, [name, w, h]]) => [
      k,
      name + ' · ' + (w > h ? '16:9' : h === 1350 ? '4:5' : '9:16'),
    ]),
  );
  return (
    <section className="min-w-0 space-y-4">
      <fieldset disabled={busy || !ready} className="min-w-0 space-y-4">
        <div className={panel}>
          <div className={controls}>
            <MonitorPlay className="text-[#a92e5d]" />
            <h2 className="text-xl font-semibold">Studio Iklan Sinematik</h2>
          </div>
          <p className={help}>
            {brand.businessName} ·{' '}
            {dirty
              ? 'Perubahan belum disimpan'
              : draft === saved
                ? 'Draf tersimpan di perangkat ini'
                : 'Konsep iklan'}
          </p>
          <div className={group}>
            {input('Nama produk', b.name, 46, (name) => brief({ name }))}
            {input('Calon pelanggan', b.audience, 140, (audience) => brief({ audience }))}
          </div>
          {input(
            'Fitur, masalah pelanggan, dan manfaat yang bisa dibuktikan',
            b.features,
            1400,
            (features) => brief({ features }),
            4,
          )}
          <div className={group}>
            {input('Ajakan di akhir iklan', b.cta, 42, (cta) => brief({ cta }))}
            {input('Alamat tujuan (opsional)', b.destination, 54, (destination) => brief({ destination }))}
            {choose('Gaya cerita', b.genre, genres, (genre) => brief({ genre }))}
            {choose(
              'Durasi utama',
              String(b.duration),
              Object.fromEntries(lengths.map((d) => [d, d + ' detik'])),
              (v) => brief({ duration: Number(v) as Brief['duration'] }),
            )}
            {choose(
              'Bahasa naskah',
              b.language,
              { 'id-ID': 'Indonesia', 'en-US': 'Inggris Amerika' },
              (language) => brief({ language }),
            )}
            {choose('Tujuan utama', draft.platform, choices, (platform) =>
              edit({ platform: platform as Platform }),
            )}
          </div>
          <div className={controls}>
            <button
              className={secondary}
              disabled={!!incoming || !!proposal.length}
              onClick={() =>
                void job('Menyimpan', async () => {
                  await localDraft(key, draft);
                  save(draft);
                  mark(false);
                  tell('Draf disimpan di perangkat ini.');
                })
              }
            >
              <Save size={17} />
              Simpan draf lokal
            </button>
            {saved && !dirty && !incoming && !proposal.length && saved !== draft && (
              <button className={secondary} onClick={() => reset(saved)}>
                Buka draf tersimpan
              </button>
            )}
            {(dirty || incoming || proposal.length > 0) && (
              <button className={secondary} onClick={() => reset(saved || start(brand))}>
                Batalkan perubahan
              </button>
            )}
          </div>
          <p className={help}>
            Satu draf per bisnis di browser ini. Menyimpan akan mengganti draf sebelumnya. Video perlu diunduh
            terpisah.
          </p>
        </div>
        <div className={panel}>
          <div className={group + ' items-end'}>
            {choose('Musik latar', music, musicStyles, (value) => edit({ music: value }))}
            <div>
              <button type="button" className={secondary} onClick={sampleMusic}>
                {listening ? <Square size={16} /> : <Play size={16} />}
                {listening ? 'Hentikan musik' : 'Dengarkan 10 detik'}
              </button>
            </div>
          </div>
          <p className={help}>
            {
              {
                pop: 'Petikan ceria dan perkusi ringan untuk cerita sehari-hari.',
                funk: 'Piano elektrik dan bas berirama santai untuk demo produk.',
                electro: 'Synth dan ketukan cepat untuk promosi singkat.',
                cinematic: 'Piano dan gesekan senar untuk cerita yang lebih emosional.',
              }[music]
            }{' '}
            Pratinjau musik tidak memakai kuota.
          </p>
          {musicError && (
            <p role="alert" className="text-red-800">
              {musicError}
            </p>
          )}
        </div>
        <div className={panel}>
          <h3 className={title}>Logo & layar aplikasi</h3>
          <p className={help}>
            Gunakan gambar asli yang aman ditampilkan. Buang nama, rekening, PIN, dan data transaksi sebelum
            menambahkan layar. Maksimal enam layar.
          </p>
          <div className={group}>
            {choose('Bingkai perangkat', draft.device, devices, (device) => edit({ device }))}
            <div className={controls}>
              {(['color', 'accent'] as const).map((k) => (
                <label key={k}>
                  {k === 'color' ? 'Warna utama' : 'Aksen'}
                  <input
                    className="block h-11 w-20"
                    type="color"
                    value={draft[k]}
                    onChange={(e) => edit({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </div>
          {vault.length > 0 && (
            <div className={group}>
              {choose(
                'Dari Profil & aset',
                assetId,
                { '': 'Pilih gambar', ...Object.fromEntries(vault.map((a) => [a.id, a.title])) },
                selectAsset,
              )}
              <div className={controls}>
                <button className={secondary} disabled={!assetId} onClick={() => attach(true)}>
                  Pakai sebagai logo
                </button>
                <button
                  className={secondary}
                  disabled={!assetId || !!incoming || draft.screens.length >= 6}
                  onClick={() => attach(false)}
                >
                  Pakai sebagai layar
                </button>
              </div>
            </div>
          )}
          <div className={group}>
            {[true, false].map((logo) => (
              <label key={String(logo)} className="min-w-0 font-medium">
                {logo ? 'Logo dari perangkat' : 'Layar dari perangkat'}
                <input
                  className={field}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!logo && (!!incoming || draft.screens.length >= 6)}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) attach(logo, [file]);
                  }}
                />
              </label>
            ))}
          </div>
          {draft.logo && (
            <div className="rounded-xl p-3" style={{ backgroundColor: draft.color }}>
              <Picture blob={draft.logo} alt="Logo terpilih" />
            </div>
          )}
          {incoming && (
            <div className="space-y-3 rounded-xl border border-neutral-300 bg-neutral-50 p-4">
              <h4 className="font-semibold">Pilih area aman</h4>
              <Picture blob={incoming} alt="Area terang akan digunakan" edges={edges} />
              <p className={help}>Bagian gelap dibuang dari salinan iklan. File asli tetap utuh.</p>
              <div className={group}>
                {['Kiri', 'Atas', 'Kanan', 'Bawah'].map((label, i) => (
                  <label key={label}>
                    Potong {label.toLowerCase()} · {edges[i]}%
                    <input
                      type="range"
                      className="block min-h-11 w-full"
                      min="0"
                      max={96 - edges[(i + 2) % 4]}
                      value={edges[i]}
                      onChange={(e) => trim(edges.map((v, j) => (i === j ? Number(e.target.value) : v)))}
                    />
                  </label>
                ))}
              </div>
              <div className={controls}>
                <button
                  className={primary}
                  onClick={() =>
                    void job('Menyiapkan layar', async (signal) => {
                      const blob = edges.some(Boolean) ? await crop(incoming, edges) : incoming;
                      await photo(blob);
                      signal.throwIfAborted();
                      edit({ screens: [...draft.screens, { blob, label: '', x: 0.5, y: 0.5, zoom: 2 }] });
                      offer(undefined);
                    })
                  }
                >
                  Tambahkan area ini
                </button>
                <button
                  className={secondary}
                  onClick={() => {
                    offer(undefined);
                    tell('');
                  }}
                >
                  Batal
                </button>
              </div>
            </div>
          )}
          <div className={group}>
            {draft.screens.map((s, i) => {
              const change = (v: Partial<Still>) =>
                edit({ screens: draft.screens.map((p, j) => (i === j ? { ...p, ...v } : p)) });
              return (
                <div key={i} className="min-w-0 space-y-3 rounded-xl border border-neutral-200 p-3">
                  {input('Fitur pada layar ' + (i + 1), s.label, 52, (label) => change({ label }))}
                  <Picture alt={'Titik fokus layar ' + (i + 1)} blob={s.blob} focus={s} change={change} />
                  <p className={help}>Ketuk bagian yang akan disorot atau atur dengan penggeser.</p>
                  {(['x', 'y', 'zoom'] as const).map((k) => (
                    <label key={k} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                      {k === 'zoom' ? 'Zoom ' + s.zoom + '×' : k === 'x' ? 'Horizontal' : 'Vertikal'}
                      <input
                        type="range"
                        className="min-w-0 flex-1"
                        min={k === 'zoom' ? 1 : 0}
                        max={k === 'zoom' ? 5 : 1}
                        step={k === 'zoom' ? 0.1 : 0.01}
                        value={s[k]}
                        onChange={(e) => change({ [k]: Number(e.target.value) })}
                      />
                    </label>
                  ))}
                  <button
                    className={secondary}
                    onClick={() =>
                      edit({
                        screens: draft.screens.filter((_, j) => i !== j),
                        rows: rows.map((r) => ({
                          ...r,
                          screen: r.screen === i ? -1 : r.screen > i ? r.screen - 1 : r.screen,
                        })),
                      })
                    }
                  >
                    <Trash2 size={16} />
                    Hapus layar {i + 1}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        <div className={panel}>
          <h3 className={title}>Naskah & urutan adegan</h3>
          <p className={help}>
            AI menerima ringkasan produk dan nama fitur. Gambar diproses di perangkat. Periksa bahasa ajakan
            dan kesesuaian tiap adegan dengan layar asli.
          </p>
          {!pass && (
            <p className={help}>
              Lengkapi produk, calon pelanggan, manfaat, ajakan, logo dan nama setiap layar.
            </p>
          )}
          <div className={controls}>
            <button disabled={!pass} className={primary} onClick={propose}>
              Usulkan naskah dengan AI
            </button>
            {!rows.length && !proposal.length && (
              <button
                disabled={!pass}
                className={secondary}
                onClick={() => edit({ rows: layout(b).map((slot) => ({ ...slot, headline: '', line: '' })) })}
              >
                Tulis sendiri
              </button>
            )}
          </div>
          {!!proposal.length && (
            <aside className="space-y-3 rounded-xl border border-[#e7c7d4] bg-[#fcf6f9] p-4">
              <h4 className="font-semibold">Usulan AI · belum diterapkan</h4>
              {proposal.map((r, i) => (
                <div key={i}>
                  <strong>
                    {i + 1} · {r.headline}
                  </strong>
                  <p>{r.line}</p>
                </div>
              ))}
              <div className={controls}>
                <button className={primary} onClick={() => edit({ rows: proposal })}>
                  Terapkan ke naskah
                </button>
                <button
                  className={secondary}
                  onClick={() => {
                    suggest([]);
                    tell('');
                  }}
                >
                  Buang usulan
                </button>
              </div>
            </aside>
          )}
          {rows.map((r, i) => (
            <details key={i} className="min-w-0 border-t border-neutral-200 py-2">
              <summary className="min-h-11 cursor-pointer break-words py-3 font-semibold">
                {i + 1} · {shots[r.kind]} · {r.headline || 'Belum diisi'}
              </summary>
              <div className="min-w-0 space-y-3">
                {input('Judul adegan ' + (i + 1), r.headline, 45, (headline) => scene(i, { headline }))}
                {input('Narasi ' + (i + 1), r.line, 178, (line) => scene(i, { line }), 2)}
                {i > 0 &&
                  i < rows.length - 1 &&
                  choose(
                    'Visual ' + (i + 1),
                    r.kind,
                    Object.fromEntries(Object.entries(shots).filter(([k]) => !['opener', 'end'].includes(k))),
                    (kind) =>
                      scene(i, {
                        kind: kind as Scene['kind'],
                        chart:
                          kind === 'chart'
                            ? r.chart || Array.from({ length: 3 }, () => ({ label: '', amount: '' }))
                            : undefined,
                      }),
                  )}
                {r.kind === 'chart' &&
                  r.chart?.map((v, j) => (
                    <div className={group} key={j}>
                      {(['label', 'amount'] as const).map((k) => (
                        <div key={k}>
                          {input(
                            (k === 'label' ? 'Label ' : 'Nilai ') + (j + 1),
                            v[k],
                            k === 'label' ? 16 : 11,
                            (text) =>
                              scene(i, {
                                chart: r.chart?.map((d, index) => (index === j ? { ...d, [k]: text } : d)),
                              }),
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                {['demo', 'focus'].includes(r.kind) &&
                  choose(
                    'Layar adegan ' + (i + 1),
                    String(r.screen),
                    {
                      '-1': 'Pilih layar',
                      ...Object.fromEntries(b.screens.map((s, j) => [j, j + 1 + ' · ' + s])),
                    },
                    (v) => scene(i, { screen: Number(v) }),
                  )}
              </div>
            </details>
          ))}
          {!!rows.length && (
            <p className={help}>
              Mengubah durasi mempertahankan isi adegan. Untuk susunan baru sesuai durasi dan gaya, minta
              usulan baru.
            </p>
          )}
        </div>
        {!!rows.length && (
          <div className={panel}>
            <h3 className={title}>Suara & produksi</h3>
            <div className={group}>
              {choose(
                'Narator',
                draft.speaker,
                { Kore: 'Kore · Wanita', Achird: 'Achird · Pria', none: 'Musik dan teks saja' },
                (speaker) => edit({ speaker }),
              )}
              {draft.speaker !== 'none' &&
                choose('Tempo narator', draft.tone, tones, (tone) => edit({ tone }))}
            </div>
            <p className={help}>
              Subtitle mengikuti rekaman per adegan. Musik otomatis merendah saat narator berbicara. Pembuatan
              naskah dan suara AI menggunakan kuota.
            </p>
            {issues.length > 0 && (
              <ul className="space-y-1 text-sm text-amber-900">
                {issues.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            )}
            <div className={controls}>
              {rows.map((r, i) => (
                <button key={i} className={secondary} disabled={!enabled} onClick={() => play(i)}>
                  <Play size={14} />
                  {i + 1} · {shots[r.kind]}
                </button>
              ))}
            </div>
          </div>
        )}
      </fieldset>
      <div hidden={!preview} className={panel}>
        <strong>{preview}</strong>
        <canvas
          ref={canvas}
          aria-label="Pratinjau iklan"
          className="mx-auto max-h-96 max-w-full rounded-lg object-contain"
        />
      </div>
      {rows.length > 0 && (
        <div className={panel}>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0"
              checked={checked}
              disabled={!enabled || busy || !ready}
              onChange={(e) => approve(e.target.checked)}
            />
            Saya sudah memeriksa isi naskah, logo, klaim, ajakan dan data pribadi di setiap layar.
          </label>
          <p className={help}>
            Paket enam tujuan memakai versi utama hingga 60 detik untuk YouTube dan Shorts, 30 detik untuk
            Reels dan Feed, serta 15 detik untuk Facebook Ads dan TikTok. Potongan dapat bertambah hingga 15
            detik agar ucapan utuh. Periksa alur setiap versi sebelum tayang.
          </p>
          <div className={controls}>
            <button
              disabled={!ready || !checked || !enabled || busy}
              className={primary}
              onClick={() => produce(false)}
            >
              Produksi {platforms[draft.platform][0]} · {b.duration} detik
            </button>
            <button
              disabled={!ready || !checked || !enabled || busy}
              className={secondary}
              onClick={() => produce(true)}
            >
              Produksi untuk 6 tujuan
            </button>
          </div>
          <p className={help}>
            Ekspor berjalan di tab ini. Biarkan terbuka sampai selesai. Tidak ada unggahan otomatis.
          </p>
        </div>
      )}
      {(busy || error || status) && (
        <div ref={area} className={panel}>
          {error && (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          )}
          <p role="status">{status}</p>
          {busy && (
            <>
              <progress
                className="w-full accent-[#a92e5d]"
                aria-label="Progres produksi"
                value={percent || undefined}
                max={100}
              />
              <div className={controls}>
                {percent > 0 && <span>{percent}%</span>}
                <button className={secondary} onClick={() => abort.current?.abort()}>
                  Hentikan proses
                </button>
              </div>
            </>
          )}
        </div>
      )}
      <div className={group} ref={videos} onPlayCapture={stopMusic}>
        {results.map((r) => (
          <div className={panel} key={r.platform}>
            <h3 className={title}>
              {platforms[r.platform][0]} · {r.duration.toFixed(2)} detik
            </h3>
            <video
              controls
              playsInline
              preload="metadata"
              src={r.url}
              className="max-h-96 w-full rounded-xl bg-black"
            />
            <p className={help}>
              {r.count} adegan · {platforms[r.platform][1]} × {platforms[r.platform][2]} · Puncak audio
              sebelum ekspor {r.peakDb.toFixed(1)} dBFS · Bingkai akhir terdekode
            </p>
            <a className={secondary} href={r.url} download={b.name + '-' + r.platform + '-' + music + '.mp4'}>
              <Download size={16} />
              Unduh MP4
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}
