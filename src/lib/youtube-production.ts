import { z } from 'zod';
import type { ShotReview } from './documentary-direction';
import { documentaryShots } from './documentary-shots';
import { dawnwrittenChannelId } from './dawnwritten-story';

export const youtubeLanguages = ['id-ID', 'en-US'] as const;
export type YouTubeLanguage = typeof youtubeLanguages[number];
export const youtubeLanguageLabels = { 'id-ID': 'Indonesia', 'en-US': 'Inggris (Amerika Serikat)' };
export const youtubeDeliveryDefaults = {
  'id-ID': 'Percakapan Indonesia yang hangat dan ekspresif, dengan jeda singkat dan penekanan alami.',
  'en-US': 'Natural American English. Tell the story to one listener, with warmth and room to breathe at turning points.',
};
export const youtubeVoices = ['marin', 'cedar', 'coral', 'ash', 'sage', 'shimmer', 'echo', 'alloy', 'ballad', 'verse', 'achird'] as const;
export const youtubeVoiceSchema = z.enum(youtubeVoices);
export const youtubeCharacterSchema = z.object({
  id: z.string().regex(/^actor_[1-5]$/),
  name: z.string().trim().min(1).max(60),
  appearance: z.string().trim().min(15).max(1000),
  voice: youtubeVoiceSchema,
  delivery: z.string().trim().max(500),
}).strict();
export const youtubeStoryGenres = ['auto', 'true_story', 'success', 'history', 'fiction', 'horror', 'drama', 'tutorial', 'other'] as const;
export type YouTubeStoryGenre = typeof youtubeStoryGenres[number];
export const youtubeGenreLabels: Record<YouTubeStoryGenre, string> = {
  auto: 'Otomatis sesuai topik', true_story: 'Kisah nyata', success: 'Kisah sukses', history: 'Sejarah',
  fiction: 'Fiksi', horror: 'Horor', drama: 'Drama (termasuk drakor dan dracin)', tutorial: 'Edukasi / tutorial', other: 'Lainnya',
};
export const youtubeProductionSettings = z.object({
  kind: z.enum(['short', 'video']),
  // Block count is one per episode for story Shorts, one per minute otherwise.
  story: z.literal(true).optional(),
  minutes: z.number().int().min(1).max(120),
  topic: z.string().trim().min(8).max(4000),
  language: z.enum(youtubeLanguages).optional(),
  genre: z.enum(youtubeStoryGenres).optional(),
  direction: z.string().trim().max(2000).default(''),
  voice: youtubeVoiceSchema,
  delivery: z.string().trim().max(800).default(''),
  characters: z.array(youtubeCharacterSchema).max(5).default([]),
}).strict().refine(value => value.story ? value.kind === 'short' && value.minutes <= 80 : value.kind !== 'short' || value.minutes === 1, 'Jumlah bagian Shorts tidak valid.');

export type YouTubeProductionSettings = z.infer<typeof youtubeProductionSettings>;
/** At 25 fps. Only an explicit factual genre may introduce a film as a true story. */
export function youtubeOpeningFrames({ kind, genre }: Pick<YouTubeProductionSettings, 'kind' | 'genre'>) {
  return kind === 'video' && (genre === 'true_story' || genre === 'history' || genre === 'success') ? 150 : 0;
}
export function youtubeNarratorDelivery(settings: Pick<YouTubeProductionSettings, 'topic' | 'delivery'>) {
  const brief = settings.topic.match(/^\s*(?:[-*]\s*)?(?:voice[ -]?over|suara narator|narrator voice)\s*:\s*([^\n]{1,300})/im)?.[1];
  return [settings.delivery, brief].filter(Boolean).join(' ');
}

export const youtubeSceneSchema = z.object({
  title: z.string().trim().min(1).max(48),
  supporting: z.string().trim().min(1).max(110),
  narration: z.string().trim().min(1).max(650),
  lines: z.array(z.object({ speakerId: z.string().regex(/^(narrator|actor_[1-5])$/), text: z.string().trim().min(1).max(650) }).strict()).min(1).max(6),
  characterIds: z.array(z.string().regex(/^actor_[1-5]$/)).max(5),
  visual: z.string().trim().min(20).max(1200),
}).strict();
export const youtubeBlockSchema = z.object({ scenes: z.array(youtubeSceneSchema).min(1) }).strict();
export type YouTubeScene = z.infer<typeof youtubeSceneSchema>;
export type YouTubeScriptBlock = z.infer<typeof youtubeBlockSchema> & { index: number; chapter: string; nextOpening?: string };
export type YouTubeOutline = { title: string; description: string; chapters: string[] };
export type YouTubeProductionState = 'planning' | 'scripting' | 'script_review' | 'characters' | 'character_review' | 'producing' | 'ready' | 'cancelled' | 'attention';
export type YouTubeUsageSummary = { partial: boolean; stages: Partial<Record<'script' | 'images' | 'voice', {
  calls: number; usd: number; unpriced: number; input: number; output: number; characters: number;
}>> };
export type YouTubeProduction = {
  episodeSeconds?: number[];
  reusedMotion?: boolean;
  filmStyle?: import('./dawnwritten-story').FilmStyle;
  filmPlan?: import('./dawnwritten-story').FilmPlan;
  shortFilm?: {
    seconds: number;
    shots: { at: number; label: string }[];
    notes?: string[];
    review?: { loudness: number; peak: number; warnings: string[] };
  };
  thumbnailSubmitted?: boolean;
  thumbnails?: { options: (string | null)[]; selected: string | null };
  aiUsage?: YouTubeUsageSummary;
  id: string; revision: number; settings: YouTubeProductionSettings; state: YouTubeProductionState;
  scriptSource?: 'imported'; outline?: YouTubeOutline; blocks: YouTubeScriptBlock[]; completedScenes: number;
  createdAt: number; updatedAt: number; retryAt?: number; message?: string;
  animationAvailable?: boolean; animation3d?: boolean; documentary3d?: boolean; documentaryVersion?: 2;
  cinematicDetails?: boolean;
  shotReview?: ShotReview;
  timedLongForm?: boolean; durationSeconds?: number; videoBytes?: number;
  portraits?: string[];
  sceneFrames?: number[];
  openingFrames?: number;
  progress?: { images: number; audio: number; rendered: number; characters: number; attempts: number; working: boolean; checkedAt: number };
};
// Keep this in sync with the field projection in the history query.
export function productionSummary(job: Pick<YouTubeProduction, 'id' | 'state' | 'createdAt' | 'settings' | 'outline' | 'shortFilm'>) {
  return {
    id: job.id, state: job.state, createdAt: job.createdAt,
    title: job.outline?.title || job.settings.topic, minutes: job.settings.minutes,
    seconds: job.shortFilm?.seconds, ...(job.settings.story ? { parts: job.settings.minutes } : {}),
  };
}
export type ProductionSummary = ReturnType<typeof productionSummary>;
export type ProductionProgressStep = { id: string; label: string; done: number; total: number; status: 'complete' | 'current' | 'waiting' };
// Same eligibility as scripts/dawnwritten-3d/attach.ts. A plan is not an attached pack.
export function supportsDawnwrittenClips(settings: YouTubeProductionSettings, channelId?: string | null) {
  return channelId === dawnwrittenChannelId && settings.kind === 'video'
    && settings.language === 'en-US' && settings.characters.length === 0;
}
export function visualMode(job: YouTubeProduction, channelId?: string | null) {
  if (job.documentary3d) return 'documentary';
  if (job.animation3d || job.reusedMotion) return 'animation';
  if (job.state === 'script_review' && !job.shortFilm && !job.filmStyle) {
    if (job.animationAvailable) return 'attached';
    if (supportsDawnwrittenClips(job.settings, channelId)) return 'planned';
  }
  return 'images';
}
export function productionProgress(value: YouTubeProduction, channelId?: string | null) {
  const mode = visualMode(value, channelId);
  const count = value.blocks.reduce((sum, block) => sum + block.scenes.length, 0), p = value.progress;
  const bounded = (n: number | undefined, total: number) => Math.max(0, Math.min(total, Number.isFinite(n) ? Math.floor(n!) : 0));
  const scripts = bounded(value.blocks.length, value.settings.minutes);
  const procedural = mode === 'planned' || mode === 'documentary';
  const images = { id: 'images', label: mode === 'images' ? 'Gambar adegan' : procedural ? 'Bidikan 3D' : 'Klip animasi 3D',
    done: mode === 'attached' || value.reusedMotion ? count : bounded(p?.images, count), total: count };
  if (procedural) {
    images.done = images.total = 0;
    let offset = 0;
    for (const block of value.blocks) {
      const frames = value.sceneFrames?.slice(offset, offset + block.scenes.length);
      const shots = documentaryShots(block, frames);
      images.total += shots.length;
      const saved = frames?.slice(0, Math.max(0, (p?.images ?? 0) - offset)).reduce((a,b) => a+b, 0) ?? 0;
      images.done += shots.filter(s => s.end <= saved).length;
      offset += block.scenes.length;
    }
  }
  const audio = { id: 'audio', label: 'Narasi & dialog', done: bounded(p?.audio, value.settings.minutes), total: value.settings.minutes };
  const files = value.settings.story ? value.settings.minutes : 1;
  const rows = [
    { id: 'script', label: 'Naskah', done: scripts + (value.outline ? 1 : 0), total: value.settings.minutes + 1 },
    ...(value.settings.characters.length ? [{ id: 'characters', label: 'Karakter & contoh suara', done: bounded(p?.characters ?? value.portraits?.length, value.settings.characters.length), total: value.settings.characters.length }] : []),
    ...(value.timedLongForm || procedural ? [audio, images] : [images, audio]),
    { id: 'render', label: 'Video akhir', done: bounded(p?.rendered ?? value.completedScenes, count) + (value.state === 'ready' ? files : value.episodeSeconds?.length ?? 0), total: count + files },
  ];
  // A completed production confirms all stages, including records predating detailed counters.
  if (value.state === 'ready') rows.forEach(row => { row.done = row.total; });
  const first = rows.findIndex(row => row.done < row.total);
  const steps: ProductionProgressStep[] = rows.map((row, index) => ({ ...row, status: row.total > 0 && row.done === row.total ? 'complete' : index === first ? 'current' : 'waiting' }));
  const phase = first < 0 ? 'complete' : rows[first].id;
  let detail = phase === 'script' ? value.outline ? `Menulis naskah ${value.settings.story ? 'Part' : 'menit'} ${Math.min(scripts + 1, value.settings.minutes)} dari ${value.settings.minutes}` : 'Menyusun alur dan kerangka video'
    : phase === 'characters' ? `Membuat acuan karakter dan contoh suara ${Math.min((p?.characters ?? 0) + 1, value.settings.characters.length)} dari ${value.settings.characters.length}`
    : phase === 'images' && procedural && value.shotReview && (!value.shotReview.total || value.shotReview.checked < value.shotReview.total)
      ? `Memeriksa kemiripan visual · ${value.shotReview.checked} dari ${images.total} bidikan`
    : phase === 'images' && procedural ? `Merender bidikan 3D · ${images.done} dari ${images.total} selesai`
    : phase === 'images' && mode !== 'images' ? 'Menunggu kelengkapan klip animasi 3D.'
    : phase === 'images' ? p ? `Membuat gambar adegan ${Math.min(p.images + 1, count)} dari ${count}` : 'Menyiapkan gambar dan suara'
    : phase === 'audio' ? `Membuat suara untuk ${value.settings.story ? 'Part' : 'menit'} ${Math.min((p?.audio ?? 0) + 1, value.settings.minutes)} dari ${value.settings.minutes}`
    : phase === 'render' ? (p?.rendered ?? value.completedScenes) >= count ? files > 1 ? 'Menggabungkan Part ' + ((value.episodeSeconds?.length ?? 0) + 1) + ' dari ' + files : 'Menggabungkan adegan menjadi video akhir' : `Merender adegan ${Math.min((p?.rendered ?? value.completedScenes) + 1, count)} dari ${count}` : 'Video selesai dan siap diputar';
  if (value.state === 'script_review') detail = value.settings.story ? 'Tinjau narasi, urutan, dan akhir setiap Part sebelum membuat media.' : mode === 'planned'
    ? 'Tinjau rencana visual 3D. Jumlah bidikan akan disesuaikan dengan durasi narasi.'
    : mode === 'attached' ? 'Klip 3D sudah terpasang. Tinjau klip sebelum memulai produksi dengan narasi.'
    : 'Naskah selesai. Menunggu tinjauan Anda sebelum membuat media.';
  if (value.state === 'character_review') detail = 'Acuan karakter selesai. Menunggu tinjauan Anda sebelum membuat adegan.';
  if (value.state === 'cancelled') detail = 'Produksi dihentikan. Bagian yang sudah selesai tetap tersimpan.';
  return { mode, steps, phase, detail, done: rows.reduce((sum, row) => sum + row.done, 0), total: rows.reduce((sum, row) => sum + row.total, 0) };
}
export function productionResources(settings: YouTubeProductionSettings) {
  return { minutes: settings.story ? Math.ceil(settings.minutes * 1.5) : settings.minutes, blocks: settings.minutes,
    minWords: settings.minutes * (settings.story ? 170 : 105), maxWords: settings.minutes * (settings.story ? 195 : 125),
    width: settings.kind === 'short' ? 720 : 1280, height: settings.kind === 'short' ? 1280 : 720 };
}
/** Resolve a global scene across minute blocks with different scene counts. */
export function youtubeSceneLocation(counts: number[], index: number) {
  if (!Number.isSafeInteger(index) || index < 0 || counts.some(count => !Number.isSafeInteger(count) || count < 1)) throw new Error('Indeks adegan tidak valid.');
  let offset = 0;
  for (let blockIndex = 0; blockIndex < counts.length; blockIndex++) {
    if (index < offset + counts[blockIndex]) return { blockIndex, sceneIndex: index - offset };
    offset += counts[blockIndex];
  }
  throw new Error('Adegan tidak ditemukan pada naskah tersimpan.');
}
export function scriptWords(scenes: YouTubeScene[]) {
  return scenes.reduce((count, scene) => count + scene.narration.trim().split(/\s+/u).length, 0);
}
export function splitYouTubeSpokenLines(lines: YouTubeScene['lines']) {
  const segmenter = new Intl.Segmenter('id', { granularity: 'sentence' });
  const groups: YouTubeScene['lines'][] = [];
  let pending: YouTubeScene['lines'] = [];
  for (const line of lines) for (const sentence of segmenter.segment(line.text)) {
    const text = sentence.segment.trim();
    if (!text) continue;
    pending.push({ speakerId: line.speakerId, text });
    if (pending.map(line => line.text).join(' ').length >= 20) { groups.push(pending); pending = []; }
  }
  if (pending.length) { if (groups.length) groups[groups.length - 1].push(...pending); else groups.push(pending); }
  return groups;
}

/** Keep complete sentences together for a landscape shot, including short lines of dialogue. */
export function longVideoPassages(lines: YouTubeScene['lines']) {
  const sentences = new Intl.Segmenter('id', { granularity: 'sentence' });
  const groups: YouTubeScene['lines'][] = [];
  let group: YouTubeScene['lines'] = [];
  let words = 0, chars = 0;
  for (const line of lines) for (const part of sentences.segment(line.text)) {
    const text = part.segment.trim();
    if (!text) continue;
    const count = text.split(/\s+/u).length;
    const changesSpeaker = group.at(-1)?.speakerId !== line.speakerId;
    const turningPoint = /^(?:kemudian|namun|bertahun-tahun kemudian|keesokan harinya|akhirnya)\b/iu.test(text);
    if (group.length && ((words >= 16 && turningPoint) || (words >= 21 && words + count > 35) ||
      chars + 1 + text.length > 650 || (changesSpeaker && group.length >= 6))) {
      groups.push(group);
      group = []; words = 0; chars = 0;
    }
    const last = group.at(-1);
    if (last?.speakerId === line.speakerId) last.text += ' ' + text;
    else group.push({ speakerId: line.speakerId, text });
    if (words) chars++;
    chars += text.length;
    words += count;
  }
  if (group.length) groups.push(group);
  return groups;
}

/** Preserve the script and speaker bindings when an editor splits an existing shot. */
export function segmentYouTubeNarration(block: YouTubeScriptBlock): YouTubeScriptBlock {
  return { ...block, scenes: block.scenes.flatMap(scene => {
    return splitYouTubeSpokenLines(scene.lines).map(lines => {
      const narration = lines.map(line => line.text).join(' ');
      let supporting = narration;
      if (supporting.length > 110) {
        supporting = narration.slice(0, 107).replace(/\s+\S*$/u, '') + '…';
      }
      return { ...scene, narration, lines, supporting };
    });
  }) };
}
export function validateScriptBlock(value: unknown, imported = false, story?: { index: number; total: number }): z.infer<typeof youtubeBlockSchema> {
  const block = youtubeBlockSchema.parse(value);
  const words = scriptWords(block.scenes);
  if (story) {
    if (words < 170 || words > 195) throw new Error('Part ini berisi ' + words + ' kata. Gunakan 170–195 kata.');
    const lines = block.scenes.flatMap(scene => scene.lines);
    const spoken = lines.filter(line => line.speakerId === 'narrator').reduce((n, l) => n + l.text.split(/\s+/u).length, 0);
    if (spoken < words * .8 || lines[0].speakerId !== 'narrator' || lines.at(-1)?.speakerId !== 'narrator')
      throw new Error('Narator harus membuka, menutup, dan membawakan minimal 80% kata.');
    const end = lines.at(-1)!.text;
    if (story.index + 1 < story.total ? !end.endsWith('?') || /(?:part|bagian|episode)\s*(?:berikut|selanjut|\d)|what happens next|apa (?:yang terjadi )?selanjutnya/iu.test(end)
      : !/[.!…]$/u.test(end))
      throw new Error('Akhiri dengan pertanyaan spesifik tentang kejadian berikutnya. Part terakhir harus tuntas.');
  } else if (!imported && (words < 105 || words > 125)) throw new Error('Setiap menit membutuhkan 105–125 kata narasi.');
  for (const scene of block.scenes) {
    if (!imported && scene.narration.length < 20) throw new Error('Narasi adegan terlalu singkat.');
    if (scene.lines.map(line => line.text).join(' ').replace(/\s+/gu, ' ').trim() !== scene.narration.replace(/\s+/gu, ' ').trim()) throw new Error('Dialog dan narasi adegan harus sama.');
  }
  return block;
}
export function validateCast(block: YouTubeScriptBlock, settings: YouTubeProductionSettings) {
  const ids = new Set(settings.characters.map(character => character.id));
  if (ids.size !== settings.characters.length) throw new Error('ID karakter harus unik.');
  for (const scene of block.scenes) {
    if (scene.characterIds.some(id => !ids.has(id)) || scene.lines.some(line => line.speakerId !== 'narrator' && !ids.has(line.speakerId))) throw new Error('Adegan memakai karakter di luar daftar pemeran.');
  }
}
export const productionStageLabel: Record<YouTubeProductionState, string> = {
  planning: 'Menyusun alur dan bab', scripting: 'Menulis naskah tiap adegan', script_review: 'Naskah siap ditinjau',
  producing: 'Memproduksi gambar, suara, dan video', ready: 'Video siap ditinjau',
  characters: 'Membuat acuan karakter', character_review: 'Acuan karakter siap ditinjau',
  cancelled: 'Dihentikan', attention: 'Perlu diperiksa',
};
