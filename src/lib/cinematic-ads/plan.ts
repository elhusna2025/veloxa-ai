import { z } from 'zod';
import type { BrandProfile, BrandVaultAsset } from '../veloxa-types';
import type { Cut } from '../cinematic/director';

export const platforms = {
  youtube: ['YouTube', 1920, 1080, 60],
  shorts: ['YouTube Shorts', 1080, 1920, 60],
  instagram: ['Instagram Reels', 1080, 1920, 30],
  facebook: ['Facebook Ads', 1080, 1920, 15],
  feed: ['Instagram Feed', 1080, 1350, 30],
  tiktok: ['TikTok', 1080, 1920, 15],
} as const;
export type Platform = keyof typeof platforms;
export const genres = {
  emotion: 'Emosional',
  problem: 'Masalah & solusi',
  cinema: 'Sinematik',
  demo: 'Demo aplikasi',
  comedy: 'Komedi',
  premium: 'Premium',
  sales: 'Penawaran langsung',
};
export const lengths = [15, 30, 45, 60, 90] as const;
export const tones = { warm: 'Hangat', calm: 'Profesional', casual: 'Santai', sales: 'Persuasif' };
export const devices = { laptop: 'Laptop', desktop: 'Monitor', phone: 'Ponsel' };
export const shots = {
  opener: 'Pembuka',
  owner: 'Tokoh',
  pressure: 'Tumpukan nota',
  chart: 'Grafik perbandingan',
  reveal: 'Perkenalan produk',
  demo: 'Demo layar',
  focus: 'Sorot fitur',
  relief: 'Hasil',
  end: 'Logo & ajakan',
};
export type Shot = keyof typeof shots;
export const briefSchema = z.strictObject({
  name: z.string().trim().min(1).max(46),
  audience: z.string().trim().min(1).max(140),
  features: z.string().trim().min(5).max(1400),
  cta: z.string().trim().min(2).max(42),
  destination: z.string().trim().max(54),
  genre: z.enum(Object.keys(genres) as (keyof typeof genres)[]),
  language: z.enum(['id-ID', 'en-US']),
  duration: z.union(lengths.map((d) => z.literal(d))),
  screens: z.array(z.string().trim().min(1).max(52)).min(1).max(6),
});
export type Brief = z.infer<typeof briefSchema>;
export const copySchema = z.strictObject({
  headline: z.string().trim().min(1).max(45),
  line: z.string().trim().min(1).max(178),
});
export type Copy = z.infer<typeof copySchema>;
export type Scene = Copy & { kind: Shot; screen: number; chart?: { label: string; amount: string }[] };
export type Voice = { language: Brief['language']; speaker: 'Achird' | 'Kore'; tone: keyof typeof tones };
export type Focus = { x: number; y: number; zoom: number };
export type Screen = Focus & { image: HTMLImageElement; label: string };
export type Media = {
  logo: HTMLImageElement;
  screens: Screen[];
  color: string;
  accent: string;
  device: keyof typeof devices;
};
export const fps = 24;
export const ordered: Record<number, Shot[]> = {
  15: ['opener', 'demo', 'end'],
  30: ['opener', 'pressure', 'demo', 'relief', 'end'],
  45: ['opener', 'owner', 'pressure', 'reveal', 'demo', 'focus', 'end'],
  60: ['opener', 'owner', 'pressure', 'reveal', 'demo', 'focus', 'relief', 'end'],
  90: ['opener', 'owner', 'pressure', 'reveal', 'demo', 'focus', 'demo', 'focus', 'demo', 'relief', 'end'],
};
export function layout(b: Brief) {
  const list = [...ordered[b.duration]];
  if (b.genre === 'demo' && b.duration >= 30) list[1] = 'focus';
  if (b.genre === 'premium' && b.duration >= 45) {
    list[1] = 'reveal';
    list[3] = 'focus';
  }
  let i = 0;
  return list.map((kind) => ({
    kind,
    screen: kind === 'demo' || kind === 'focus' ? i++ % b.screens.length : 0,
  }));
}
export function bind(b: Brief, copy: Copy[]): Scene[] {
  const slots = layout(b);
  if (copy.length !== slots.length) throw Error('Usulan belum lengkap.');
  return slots.map((slot, i) => ({ ...slot, ...copySchema.parse(copy[i]) }));
}
export function variant(scenes: Scene[], duration: number, original: number) {
  if (duration === original) return scenes;
  const keep = new Set(ordered[duration]);
  if (!scenes.some((s) => s.kind === 'demo')) keep.add('focus');
  return scenes.filter((s, i) => keep.has(s.kind) && scenes.findIndex((r) => r.kind === s.kind) === i);
}
export function scoped(assets: BrandVaultAsset[], workspace: string, business: string) {
  return assets.filter(
    (a) =>
      a.workspaceId === workspace &&
      (a.businessId || 'primary') === business &&
      !a.trashedAt &&
      a.mediaType === 'photo',
  );
}
export function defaults(brand: BrandProfile) {
  return {
    name: brand.businessName.slice(0, 46),
    audience: brand.targetAudience.slice(0, 140),
    features: [
      brand.businessDescription,
      ...brand.offerings.map((o) => [o.title, o.highlight].filter(Boolean).join(' — ')),
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1400),
    cta: (brand.defaultCta || 'Pelajari selengkapnya').slice(0, 42),
    destination: (brand.websiteUrl || '')
      .replace(/^https?:\/\//, '')
      .replace(/\/$/, '')
      .slice(0, 54),
    duration: 60 as Brief['duration'],
    genre: 'problem' as Brief['genre'],
    language: 'id-ID' as Brief['language'],
  };
}
export function audit(rows: Scene[], b: Brief) {
  const errors: string[] = [];
  if (!briefSchema.safeParse(b).success)
    errors.push('Lengkapi produk, audiens, manfaat, ajakan dan nama setiap layar.');
  if (
    rows.length < 3 ||
    rows[0].kind !== 'opener' ||
    rows.at(-1)?.kind !== 'end' ||
    !rows.some((r) => r.kind === 'demo' || r.kind === 'focus')
  )
    errors.push('Pastikan ada pembuka, demo dan penutup.');
  const seen = new Set<string>();
  let total = 0;
  rows.forEach((r, i) => {
    const tag = 'Adegan ' + (i + 1) + ' · ';
    if (
      r.kind === 'chart' &&
      (!r.chart ||
        r.chart.length !== 3 ||
        r.chart.some((d) => !d.label.trim() || !/^\d{1,8}([.,]\d{1,2})?$/.test(d.amount)) ||
        !r.chart.some((d) => Number(d.amount.replace(',', '.')) > 0))
    )
      errors.push(tag + 'Isi tiga label dan nilai nonnegatif. Gunakan setidaknya satu nilai positif.');
    if (!copySchema.safeParse({ headline: r.headline, line: r.line }).success)
      errors.push(tag + 'Periksa judul dan ucapan.');
    const key = r.line.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!key || seen.has(key)) errors.push(tag + 'Narasi kosong atau berulang.');
    seen.add(key);
    total += r.line.trim().split(/\s+/).length;
    if (['demo', 'focus'].includes(r.kind) && !b.screens[r.screen])
      errors.push(tag + 'Pilih layar yang sesuai.');
    if (i > 0 && rows[i - 1].kind === r.kind && rows[i - 1].screen === r.screen)
      errors.push(tag + 'Visual berurutan sama.');
  });
  if (rows.map((r) => r.line).join(' ').length > 1800) errors.push('Ringkas naskah hingga 1.800 karakter.');
  if (total > b.duration * 2.55) errors.push('Ringkas naskah agar narator memiliki ruang untuk jeda.');
  return errors;
}
export type Timed = Scene & {
  startFrame: number;
  frames: number;
  voiceStart: number;
  voiceEnd: number;
  cut: Cut;
};
export function timing(rows: Scene[], seconds: number, spoken: number[]): Timed[] {
  // Leave room for AAC padding and a held CTA. Never cut or stretch the spoken take.
  const frames = seconds * fps - 5;
  const mins = rows.map((r, i) =>
    Math.max(
      (r.kind === 'end' ? 3 : 2) * fps,
      Math.ceil(
        (Math.max(spoken[i] || 0, r.line.trim().split(/\s+/).length / 3.4) +
          (r.kind === 'end' ? 1.25 : 0.46)) *
          fps,
      ),
    ),
  );
  const extra = frames - mins.reduce((a, b) => a + b, 0);
  if (extra < 0)
    throw Error(
      'Narasi terlalu panjang sekitar ' +
        Math.ceil(-extra / fps) +
        ' detik. Ringkas kalimat atau pilih durasi lebih panjang.',
    );
  let start = 0;
  return rows.map((r, i) => {
    const size =
      mins[i] + Math.floor((extra * (i + 1)) / rows.length) - Math.floor((extra * i) / rows.length);
    const at = start;
    start += size;
    const pause = Math.min(0.68, (size / fps - (spoken[i] || 0)) * 0.4);
    const voiceStart = at / fps + pause;
    const cut: Cut = {
      index: i,
      start: at / fps,
      seconds: size / fps,
      style: r.kind === 'opener' ? 'city' : r.kind === 'owner' || r.kind === 'relief' ? 'acting' : 'type',
      text: r.line,
      headline: r.headline,
      detail: '',
      action: r.kind === 'relief' ? 'smile' : 'notice',
      prop: r.kind === 'relief' ? 'cup' : 'letter',
      place: 'store',
      mood:
        r.kind === 'relief' || r.kind === 'end'
          ? 'bright'
          : r.kind === 'pressure' || r.kind === 'owner' || r.kind === 'opener'
            ? 'tense'
            : r.kind === 'reveal'
              ? 'still'
              : 'light',
      values: [],
    };
    return {
      ...r,
      startFrame: at,
      frames: size,
      cut,
      voiceStart,
      voiceEnd: spoken[i] ? voiceStart + spoken[i] : (at + size) / fps - 0.14,
    };
  });
}
