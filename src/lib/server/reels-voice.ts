import type { DocumentReference } from 'firebase-admin/firestore';
import { recordYouTubeUsage } from './youtube-production-usage';
import OpenAI from 'openai';
import { OpenAIRealtimeWS } from 'openai/realtime/ws';
import { retakeAchirdRate, synthesizeAchird, synthesizeAchirdChapter } from './youtube-indonesian-voice';
import { paceYouTubeSpeech } from './youtube-speech-pacing';
import { masterYouTubeNarration } from './youtube-production-renderer';
import { youtubeDeliveryDefaults, youtubeVoiceSchema, type YouTubeProductionSettings } from '../youtube-production';
import { ApiError } from './http';
import { REELS_SPEC, reelsWordCount } from '../reels-spec';
import { DEFAULT_CONTENT_MODELS } from '../admin-settings';

export const REELS_VOICE_MODEL = DEFAULT_CONTENT_MODELS.voiceModel;
export const REELS_VOICE_DISCLOSURE = 'Voiceover menggunakan suara AI.';

const SAMPLE_RATE = 24_000;
const BYTES_PER_SAMPLE = 2;
const MAX_AUDIO_BYTES = REELS_SPEC.maxSourceAudioSeconds * SAMPLE_RATE * BYTES_PER_SAMPLE;
const MIN_AUDIO_SAMPLES = REELS_SPEC.minDurationSeconds * SAMPLE_RATE;
const DEFAULT_TIMEOUT_MS = 90_000;
const SCENES_PER_BATCH = 2;
const SCENE_LEAD_SAMPLES = Math.round(0.28 * SAMPLE_RATE);
const SCENE_TAIL_SAMPLES = Math.round(0.32 * SAMPLE_RATE);
const MAX_NARRATION_GAIN = 10 ** (6 / 20);
const NARRATION_PEAK = Math.floor(32767 * 10 ** (-2 / 20));
const SAFE_VOICE_ERROR = new ApiError(503, 'Voiceover Reels belum dapat dibuat. Silakan coba lagi.', 'reels_voice_unavailable');
const INVALID_SCRIPT_ERROR = new ApiError(400, `Skrip Reels harus berisi ${REELS_SPEC.minVoiceWords}–${REELS_SPEC.maxVoiceWords} kata dan maksimal ${REELS_SPEC.maxScriptChars.toLocaleString('id-ID')} karakter.`, 'invalid_reels_script');
const CONVERSATIONAL_VOICE = 'Ucapkan hanya naskah pengguna persis dalam Bahasa Indonesia. Gunakan suara percakapan yang hangat dan dekat, seperti mengobrol santai langsung dengan satu orang. Gabungkan kata menjadi frasa percakapan utuh. Variasikan intonasi dengan halus, gunakan jeda singkat saat berganti pikiran, dan pertahankan pelafalan yang jelas. Hindari penekanan seragam, jeda panjang, efek suara, dan gaya penyiar atau iklan.';
const SCENE_DELIVERY = [
  'Buka dengan rasa ingin tahu. Jika naskah dimulai dengan pertanyaan, beri intonasi tanya yang halus, lalu lanjutkan dengan nada akrab.',
  'Jelaskan langkah dengan tenang. Tekankan satu kata kunci secara halus dan sambungkan frasa berikutnya tanpa berhenti di setiap kata.',
  'Bawakan contoh atau detail berikutnya seolah sedang membantu satu orang. Beri jeda singkat setelah satu gagasan selesai.',
  'Tutup dengan nada hangat dan penuh dukungan. Bawakan kalimat terakhir dengan ritme santai dan akhiri tanpa menambah kata.',
] as const;
const INDONESIAN_LETTER_NAMES = [
  'a', 'be', 'ce', 'de', 'e', 'ef', 'ge', 'ha', 'i', 'je', 'ka', 'el', 'em',
  'en', 'o', 'pe', 'ki', 'er', 'es', 'te', 'u', 've', 'we', 'eks', 'ye', 'zet',
] as const;
const DIGIT_NAMES = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
const NUMBER_SCALES = new Map([['ribu', 1_000], ['juta', 1_000_000], ['miliar', 1_000_000_000], ['triliun', 1_000_000_000_000]]);

interface VoiceConnection {
  on(event: string, listener: (value?: unknown) => void): this;
  send(event: Record<string, unknown>): void;
  close(): void;
  socket: {
    on(event: string, listener: (...values: unknown[]) => void): unknown;
  };
}

interface VoiceDependencies {
  story?: boolean;
  createConnection?: (model: string) => VoiceConnection;
  timeoutMs?: number;
  model?: string;
  sceneLines?: readonly string[];
  reelsVoice?: YouTubeProductionSettings['voice'];
  voice?: 'marin' | 'cedar' | 'coral' | 'ash' | 'sage' | 'shimmer' | 'echo' | 'alloy' | 'ballad' | 'verse';
  delivery?: string;
  referencePcm?: Buffer;
  language?: YouTubeProductionSettings['language'];
  achirdSpeakingRate?: number;
  continuousNarrator?: boolean;
}

function spokenDirection(language: VoiceDependencies['language']) {
  return language === 'en-US' ? 'Speak only the supplied words, in conversational American English. Tell the story to one listener with natural emphasis and pauses.' : CONVERSATIONAL_VOICE;
}

interface Voiceover {
  pcm: Buffer;
  sampleRate: typeof SAMPLE_RATE;
  transcript: string;
  model: string;
  sceneDurations?: number[];
  continuousNarration?: boolean;
}

// Server-only episode takes may run long before natural-speed retakes. Reels keep their own limits.
const takeLimit = (deps: VoiceDependencies) => deps.story ? 115 * SAMPLE_RATE * BYTES_PER_SAMPLE : MAX_AUDIO_BYTES;
function isValidScript(script: string, story = false): boolean {
  if (story) return script.length <= 3200 && reelsWordCount(script) >= 40 && reelsWordCount(script) <= 220;
  if (typeof script !== 'string' || script.trim().length === 0 || script.length > REELS_SPEC.maxScriptChars) return false;
  const words = reelsWordCount(script);
  return words >= REELS_SPEC.minVoiceWords && words <= REELS_SPEC.maxVoiceWords;
}

function safeBase64Buffer(value: unknown): Buffer | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4 * Math.ceil(MAX_AUDIO_BYTES / 3) || value.length % 4 !== 0) return null;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value)) return null;
  const decoded = Buffer.from(value, 'base64');
  return decoded.toString('base64') === value ? decoded : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function productionConnection(model: string): VoiceConnection {
  const apiKey = process.env.OPENAI_API_KEY || '';
  if (!apiKey) throw SAFE_VOICE_ERROR;
  const client = new OpenAI({ apiKey, baseURL: 'https://api.openai.com/v1', maxRetries: 0 });
  return new OpenAIRealtimeWS(
    { model, options: { maxPayload: 2 * 1024 * 1024 } },
    client,
  ) as unknown as VoiceConnection;
}

export async function generateReelsVoiceover(
  script: string,
  deps: VoiceDependencies = {},
): Promise<Voiceover> {
  if (!isValidScript(script)) throw INVALID_SCRIPT_ERROR;
  if (deps.sceneLines === undefined) {
    const instructions = `${CONVERSATIONAL_VOICE} Sesuaikan panjang pembacaan untuk durasi ${REELS_SPEC.minDurationSeconds}–${REELS_SPEC.maxDurationSeconds} detik tanpa menambah kata.`;
    return requestVoice(script, instructions, deps);
  }

  const lines = deps.sceneLines;
  if (!Array.isArray(lines) || lines.length !== REELS_SPEC.sceneCount ||
    !Array.from(lines).every(line => typeof line === 'string' && line.length <= REELS_SPEC.maxSceneVoiceChars && reelsWordCount(line) > 0) ||
    lines.join(' ').trim().replace(/\s+/g, ' ') !== script.trim().replace(/\s+/g, ' ')) {
    throw INVALID_SCRIPT_ERROR;
  }
  if (!deps.createConnection) {
    return generateReelsYouTubeVoiceover(lines, deps);
  }
  return generateSceneVoiceover(lines, deps);
}

export async function resolveWorkspaceYouTubeVoice(
  ref: DocumentReference,
  workspaceId: string,
  businessId = 'primary',
): Promise<{ voice: YouTubeProductionSettings['voice']; delivery: string }> {
  const fallback = { voice: 'achird' as YouTubeProductionSettings['voice'], delivery: youtubeDeliveryDefaults['id-ID'] };
  try {
    const productionsCol = ref.firestore?.collection?.('private_youtube_productions') as
      | { where?: (field: string, op: string, value: unknown) => { limit: (n: number) => { get: () => Promise<{ docs: Array<{ data: () => Record<string, unknown> }> }> } } }
      | undefined;
    if (productionsCol && typeof productionsCol.where === 'function') {
      const snap = await productionsCol.where('workspaceId', '==', workspaceId).limit(12).get();
      const sorted = snap.docs
        .map(doc => doc.data())
        .filter(doc => typeof doc === 'object' && doc !== null)
        .sort((a, b) => {
          const aMatch = a.businessId === businessId ? 1 : 0;
          const bMatch = b.businessId === businessId ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
          return Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0);
        });
      for (const item of sorted) {
        const settings = isRecord(item.settings) ? item.settings : undefined;
        const parsedVoice = youtubeVoiceSchema.safeParse(settings?.voice);
        if (parsedVoice.success) {
          const lang = settings?.language === 'en-US' ? 'en-US' : 'id-ID';
          const delivery = typeof settings?.delivery === 'string' && settings.delivery.trim()
            ? settings.delivery.trim()
            : youtubeDeliveryDefaults[lang];
          return { voice: parsedVoice.data, delivery };
        }
      }
    }
    const prefsCol = ref.collection?.('youtube_language_preferences');
    if (prefsCol && typeof prefsCol.get === 'function') {
      const snap = await prefsCol.get();
      for (const doc of snap.docs) {
        const data = doc.data();
        const parsedVoice = youtubeVoiceSchema.safeParse(data?.voice);
        if (parsedVoice.success) {
          return { voice: parsedVoice.data, delivery: youtubeDeliveryDefaults['id-ID'] };
        }
      }
    }
  } catch {
    // Minimal in-memory Firestore doubles may omit collection queries; fall back cleanly to Achird HD.
  }
  return fallback;
}

function fitReelsSceneDurationFloor(pcm: Buffer, sceneDurations: number[]): { pcm: Buffer; sceneDurations: number[] } {
  const sampleCounts = sceneDurations.map(seconds => Math.max(1, Math.round(seconds * SAMPLE_RATE)));
  const currentSamples = sampleCounts.reduce((sum, count) => sum + count, 0);
  const currentBytes = currentSamples * BYTES_PER_SAMPLE;
  if (currentBytes > MAX_AUDIO_BYTES) throw SAFE_VOICE_ERROR;
  if (currentSamples >= MIN_AUDIO_SAMPLES) {
    return { pcm, sceneDurations };
  }
  const extraTotal = MIN_AUDIO_SAMPLES - currentSamples;
  const parts: Buffer[] = [];
  let offset = 0;
  const adjustedDurations = sampleCounts.map((count, index) => {
    const slice = index === sampleCounts.length - 1
      ? pcm.subarray(offset)
      : pcm.subarray(offset, Math.min(pcm.length, offset + count * BYTES_PER_SAMPLE));
    offset += slice.length;
    const extra = Math.floor((extraTotal * (index + 1)) / sampleCounts.length) -
      Math.floor((extraTotal * index) / sampleCounts.length);
    parts.push(slice, Buffer.alloc(extra * BYTES_PER_SAMPLE));
    return (slice.length / BYTES_PER_SAMPLE + extra) / SAMPLE_RATE;
  });
  return { pcm: Buffer.concat(parts), sceneDurations: adjustedDurations };
}

export async function generateReelsYouTubeVoiceover(
  lines: readonly string[],
  deps: VoiceDependencies = {},
): Promise<Voiceover> {
  const script = lines.join(' ');
  if (!isValidScript(script) || lines.length !== REELS_SPEC.sceneCount ||
    !lines.every(line => typeof line === 'string' && line.length <= REELS_SPEC.maxSceneVoiceChars && reelsWordCount(line) > 0)) {
    throw INVALID_SCRIPT_ERROR;
  }

  const chosenVoice: YouTubeProductionSettings['voice'] = deps.reelsVoice ?? deps.voice ?? 'achird';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? 120_000);

  const synthesizeAchirdScenes = async (rate: number) => {
    const chapter = await synthesizeAchirdChapter([...lines], controller.signal, rate, 'id-ID');
    if (chapter) return chapter;
    const takes: Buffer[] = [];
    const lead = Buffer.alloc(Math.round(0.14 * SAMPLE_RATE) * BYTES_PER_SAMPLE);
    const tail = Buffer.alloc(Math.round(0.24 * SAMPLE_RATE) * BYTES_PER_SAMPLE);
    const sceneDurations: number[] = [];
    for (const line of lines) {
      const pcm = await synthesizeAchird(line.trim(), controller.signal, rate, 'id-ID');
      const segment = Buffer.concat([lead, pcm, tail]);
      takes.push(segment);
      sceneDurations.push(segment.length / (SAMPLE_RATE * BYTES_PER_SAMPLE));
    }
    return { pcm: Buffer.concat(takes), sceneDurations };
  };

  try {
    if (chosenVoice === 'achird') {
      try {
        let take = await synthesizeAchirdScenes(deps.achirdSpeakingRate ?? 1);
        let rawSeconds = take.pcm.length / (SAMPLE_RATE * BYTES_PER_SAMPLE);
        if (rawSeconds > REELS_SPEC.maxSourceAudioSeconds - 1) {
          const fasterRate = retakeAchirdRate(deps.achirdSpeakingRate ?? 1, rawSeconds, 50);
          take = await synthesizeAchirdScenes(fasterRate);
          rawSeconds = take.pcm.length / (SAMPLE_RATE * BYTES_PER_SAMPLE);
        }
        if (rawSeconds > REELS_SPEC.maxSourceAudioSeconds) throw SAFE_VOICE_ERROR;
        const fitted = fitReelsSceneDurationFloor(take.pcm, take.sceneDurations);
        let mastered: Buffer;
        try {
          mastered = await masterYouTubeNarration(fitted.pcm);
        } catch {
          mastered = Buffer.from(fitted.pcm);
          applyNarrationGain(mastered);
        }
        return {
          pcm: mastered,
          sampleRate: SAMPLE_RATE,
          transcript: script,
          model: 'id-ID-Chirp3-HD-Achird',
          sceneDurations: fitted.sceneDurations,
          continuousNarration: true,
        };
      } catch (error) {
        if (error === SAFE_VOICE_ERROR) throw error;
        console.warn(JSON.stringify({
          event: 'reels_achird_voice_fallback_realtime',
          reason: error instanceof Error ? error.message.slice(0, 180) : 'achird_unavailable',
        }));
      }
    }

    const realtimeVoice: Exclude<YouTubeProductionSettings['voice'], 'achird'> =
      chosenVoice === 'achird' ? 'cedar' : chosenVoice;
    const raw = await generateYouTubeNarration([...lines], {
      ...deps,
      voice: realtimeVoice,
      language: deps.language ?? 'id-ID',
      delivery: deps.delivery || youtubeDeliveryDefaults['id-ID'],
      timeoutMs: deps.timeoutMs ?? 120_000,
    });
    let paced = {
      pcm: raw.pcm,
      sceneDurations: raw.sceneDurations && raw.sceneDurations.length === lines.length
        ? raw.sceneDurations
        : lines.map(() => raw.pcm.length / (SAMPLE_RATE * BYTES_PER_SAMPLE * lines.length)),
    };
    if (raw.sceneDurations && raw.sceneDurations.length === lines.length) {
      try {
        paced = paceYouTubeSpeech(raw.pcm, raw.sceneDurations, [...lines]);
      } catch {
        // Retain continuous take timing if strict silence bounds differ slightly on short clips.
      }
    }
    const fitted = fitReelsSceneDurationFloor(paced.pcm, paced.sceneDurations);
    let mastered: Buffer;
    try {
      mastered = await masterYouTubeNarration(fitted.pcm);
    } catch {
      mastered = Buffer.from(fitted.pcm);
      applyNarrationGain(mastered);
    }
    return {
      pcm: mastered,
      sampleRate: SAMPLE_RATE,
      transcript: raw.transcript || script,
      model: `${deps.model ?? REELS_VOICE_MODEL}:${realtimeVoice}`,
      sceneDurations: fitted.sceneDurations,
      continuousNarration: true,
    };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

function readSmallInteger(words: string[], start: number) {
  let next = start;
  let value = 0;
  const hundreds = DIGIT_NAMES.indexOf(words[next]);
  if (words[next] === 'seratus') { value = 100; next++; }
  else if (hundreds > 0 && words[next + 1] === 'ratus') { value = hundreds * 100; next += 2; }

  const units = DIGIT_NAMES.indexOf(words[next]);
  if (words[next] === 'sepuluh' || words[next] === 'sebelas') {
    value += words[next] === 'sepuluh' ? 10 : 11;
    next++;
  } else if (units >= 2 && words[next + 1] === 'belas') {
    value += 10 + units;
    next += 2;
  } else if (units > 0 && words[next + 1] === 'puluh') {
    value += units * 10;
    next += 2;
    const last = DIGIT_NAMES.indexOf(words[next]);
    if (last > 0) { value += last; next++; }
  } else if (units >= 0 && (units > 0 || next === start)) {
    value += units;
    next++;
  }
  return next > start ? { value, next } : null;
}

function readSpokenNumber(words: string[], start: number) {
  const first = words[start];
  if (first === undefined) return null;
  // Indonesian written amounts use dots for digit grouping and a comma for decimals.
  if (/^-?(0|[1-9]\d*)(,\d+)?$/.test(first) || /^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(first)) {
    const [integer, fraction = ''] = first.replace(/\./g, '').split(',');
    return { integer, fraction, next: start + 1 };
  }

  const negative = first === 'minus' || first === 'negatif';
  let next = start + Number(negative);
  let value = 0;
  let previousScale = Number.POSITIVE_INFINITY;
  let parsed = false;
  for (let part = readSmallInteger(words, next); part; part = readSmallInteger(words, next)) {
    parsed = true;
    next = part.next;
    const scale = NUMBER_SCALES.get(words[next]);
    if (!scale || scale >= previousScale || part.value === 0) { value += part.value; break; }
    value += part.value * scale;
    previousScale = scale;
    next++;
  }
  if (!parsed) return null;

  let fraction = '';
  if (words[next] === 'koma') {
    let end = next + 1;
    for (let digit = DIGIT_NAMES.indexOf(words[end]); digit >= 0; digit = DIGIT_NAMES.indexOf(words[end])) {
      fraction += digit;
      end++;
    }
    if (fraction.length > 0) next = end;
  }
  return { integer: `${negative ? '-' : ''}${value}`, fraction, next };
}

function spokenWords(text: string): string[] {
  const words = text.normalize('NFKC').replace(/\u2212/gu, '-')
    .replace(/\brp(?=-?\d)/giu, '$& ').replace(/\bse(ribu|juta|miliar|triliun)\b/giu, 'satu $1')
    .match(/-?\d+(?:[.,]\d+)*|[\p{L}\p{N}]+|%/gu) ?? [];
  const lower = words.map(word => word.toLocaleLowerCase('id-ID'));
  const canonical: string[] = [];
  for (let index = 0; index < words.length;) {
    const currencyPrefix = lower[index] === 'rp';
    const number = readSpokenNumber(lower, index + Number(currencyPrefix));
    if (!number) { canonical.push(words[index] === '%' ? 'persen' : words[index]); index++; continue; }
    const currencySuffix = lower[number.next] === 'rupiah';
    const fraction = number.fraction.replace(/0+$/, '');
    canonical.push(`${currencyPrefix || currencySuffix ? 'rp:' : '#'}${number.integer}${fraction ? `.${fraction}` : ''}`);
    index = number.next + Number(currencySuffix);
  }
  return canonical;
}

function matchesSpokenScript(expected: string[], transcript: string): boolean {
  // Audio transcripts can use either an acronym or its spoken Indonesian letter names.
  const actual = spokenWords(transcript.toLocaleLowerCase('id-ID'));
  let position = 0;
  for (const word of expected) {
    const lower = word.toLocaleLowerCase('id-ID');
    if (lower === actual[position]) { position++; continue; }
    if (!/^[A-Z]{2,8}$/.test(word)) return false;
    const letters = [...lower];
    const names = Array.from(word, letter => INDONESIAN_LETTER_NAMES[letter.charCodeAt(0) - 65]);
    if (!letters.every((letter, offset) => letter === actual[position + offset]) &&
      !names.every((name, offset) => name === actual[position + offset])) return false;
    position += letters.length;
  }
  return position === actual.length;
}

function applyNarrationGain(pcm: Buffer): void {
  let peak = 0;
  for (let offset = 0; offset < pcm.length; offset += BYTES_PER_SAMPLE) {
    peak = Math.max(peak, Math.abs(pcm.readInt16LE(offset)));
  }
  if (peak === 0) return;
  // One gain for the entire Reel keeps the relative levels and delivery of each scene.
  const gain = Math.min(MAX_NARRATION_GAIN, NARRATION_PEAK / peak);
  if (gain === 1) return;
  for (let offset = 0; offset < pcm.length; offset += BYTES_PER_SAMPLE) {
    pcm.writeInt16LE(Math.round(pcm.readInt16LE(offset) * gain), offset);
  }
}

async function generateSceneVoiceover(lines: readonly string[], deps: VoiceDependencies): Promise<Voiceover> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const scenes: Voiceover[] = [];

  async function narrate(line: string, index: number): Promise<Voiceover> {
    const direction = SCENE_DELIVERY[index];
    const instructions = `${CONVERSATIONAL_VOICE} ${direction} Mulai langsung dari kata pertama naskah. Jangan menyisipkan pengantar, sapaan, atau penutup tambahan. ${deps.delivery ? `Arahan pembawaan (bukan naskah): ${deps.delivery.slice(0, 800)}` : ''}`;
    const expected = spokenWords(line);
    const scene = await requestVoice(line, instructions, deps, controller.signal);
    if (matchesSpokenScript(expected, scene.transcript)) return scene;
    const corrected = await requestVoice(line, `${instructions} Pertahankan setiap kata dan urutannya.`, deps, controller.signal);
    if (matchesSpokenScript(expected, corrected.transcript)) return corrected;
    throw SAFE_VOICE_ERROR;
  }

  try {
    for (let offset = 0; offset < lines.length; offset += SCENES_PER_BATCH) {
      const batch = lines.slice(offset, offset + SCENES_PER_BATCH);
      scenes.push(...await Promise.all(batch.map((line, index) => narrate(line.trim(), offset + index))));
    }

    const lead = Buffer.alloc(SCENE_LEAD_SAMPLES * BYTES_PER_SAMPLE);
    const sceneSamples = scenes.map(scene => scene.pcm.length / BYTES_PER_SAMPLE + SCENE_LEAD_SAMPLES + SCENE_TAIL_SAMPLES);
    const totalSamples = sceneSamples.reduce((sum, samples) => sum + samples, 0);
    if (totalSamples * BYTES_PER_SAMPLE > MAX_AUDIO_BYTES) throw SAFE_VOICE_ERROR;
    const additionalSamples = Math.max(0, MIN_AUDIO_SAMPLES - totalSamples);
    const buffers: Buffer[] = [];
    const sceneDurations = scenes.map((scene, index) => {
      const extra = Math.floor(additionalSamples * (index + 1) / scenes.length) - Math.floor(additionalSamples * index / scenes.length);
      buffers.push(lead, scene.pcm, Buffer.alloc((SCENE_TAIL_SAMPLES + extra) * BYTES_PER_SAMPLE));
      return (sceneSamples[index] + extra) / SAMPLE_RATE;
    });
    const pcm = Buffer.concat(buffers);
    applyNarrationGain(pcm);
    return {
      pcm, sampleRate: SAMPLE_RATE, sceneDurations,
      transcript: scenes.map(scene => scene.transcript.trim()).join(' '), model: scenes[0].model,
    };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

/** Preserve one voice binding per speaker while timing the actual dialogue of each scene. */
export async function generateDialogueVoiceover(
  scenes: { lines: { text: string; voice: YouTubeProductionSettings['voice']; delivery: string }[] }[],
  deps: VoiceDependencies = {},
): Promise<Voiceover> {
  const script = scenes.flatMap(scene => scene.lines.map(line => line.text)).join(' ');
  if (!scenes.length || scenes.some(scene => !scene.lines.length || scene.lines.length > 6) || !isValidScript(script, deps.story)) throw INVALID_SCRIPT_ERROR;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const buffers: Buffer[][] = scenes.map(() => []);
  const lines = scenes.flatMap((scene, index) => scene.lines.map(line => ({ ...line, index })));
  try {
    if (deps.continuousNarrator && lines.every(line => line.voice === 'achird')) {
      const texts = scenes.map(scene => scene.lines.map(line => line.text).join(' '));
      const take = await synthesizeAchirdChapter(texts, controller.signal, deps.achirdSpeakingRate, deps.language);
      if (take) {
        applyNarrationGain(take.pcm);
        return { ...take, sampleRate: SAMPLE_RATE, transcript: script, model: deps.model ?? REELS_VOICE_MODEL, continuousNarration: true };
      }
      // Ambiguous scene timing: record exact lines individually so picture cues stay accurate.
    }
    for (let offset = 0; offset < lines.length; offset += 2) {
      const batch = await Promise.all(lines.slice(offset, offset + 2).map(async line => {
        if (line.voice === 'achird') return { index: line.index, pcm: await synthesizeAchird(line.text, controller.signal, deps.achirdSpeakingRate, deps.language) };
        const instructions = `${spokenDirection(deps.language)} Ucapkan hanya dialog ini. Karakter dan pembawaan: ${line.delivery.slice(0, 800)}. Jangan menambah kata atau menyebut nama pemeran sebagai label.`;
        const options = { ...deps, voice: line.voice };
        let spoken = await requestVoice(line.text, instructions, options, controller.signal);
        if (!matchesSpokenScript(spokenWords(line.text), spoken.transcript)) spoken = await requestVoice(line.text, instructions + ' Pertahankan setiap kata persis dan berurutan.', options, controller.signal);
        if (!matchesSpokenScript(spokenWords(line.text), spoken.transcript)) throw SAFE_VOICE_ERROR;
        return { index: line.index, pcm: spoken.pcm };
      }));
      for (const line of batch) buffers[line.index].push(Buffer.alloc(24000 * 2 * .12), line.pcm, Buffer.alloc(24000 * 2 * .18));
    }
    const scenePcm = buffers.map(value => Buffer.concat(value));
    const pcm = Buffer.concat(scenePcm);
    if (pcm.length > takeLimit(deps) || pcm.length < 20 * SAMPLE_RATE * 2) throw SAFE_VOICE_ERROR;
    applyNarrationGain(pcm);
    return { pcm, sampleRate: SAMPLE_RATE, transcript: script, model: deps.model ?? REELS_VOICE_MODEL,
      sceneDurations: scenePcm.map(value => value.length / (SAMPLE_RATE * 2)) };
  } finally { clearTimeout(timer); controller.abort(); }
}

/** Keep the narrator and preceding delivery in one voice-locked session per chapter. */
export async function generateYouTubeNarration(lines: string[], deps: VoiceDependencies) {
  if (!isValidScript(lines.join(' '), deps.story) || lines.some(line => !line.trim()) || !deps.voice) throw INVALID_SCRIPT_ERROR;
  const instructions = [
    deps.language === 'en-US' ? spokenDirection(deps.language) : 'Berceritalah dalam bahasa Indonesia kepada satu pendengar yang duduk di sampingmu. Ikuti makna: rasa ingin tahu sungguhan saat bertanya, beri waktu bagi jawabannya, dan lembutkan akhir pikiran. Sambungkan frasa pendek dalam satu napas. Variasikan tempo dan tekanan seperlunya. Hindari nada membaca daftar atau membuka ulang presentasi di setiap gambar.',
    'Seluruh bagian ini dibawakan oleh narator yang sama, termasuk saat mengutip. Acuan audio bila ada berasal dari narator sintetis yang sama. Ikuti warna suara itu. Ucapkan persis pesan teks terakhir pengguna, tanpa kata tambahan.',
    `Pembawaan yang dipilih: ${deps.delivery ?? ''}.`,
    `Konteks alur untuk memahami maksud dan sambungan kalimat (jangan dibacakan sekaligus): ${JSON.stringify(lines)}`,
  ].join(' ');
  const take = await requestVoice(lines, instructions, deps);
  applyNarrationGain(take.pcm);
  return take;
}

/** Short, owner-requested cast audition using the same voice/model as the final dialogue. */
export async function generateCharacterVoiceSample(name: string, voice: YouTubeProductionSettings['voice'], delivery: string, model?: string, deps: Pick<VoiceDependencies, 'createConnection' | 'language'> = {}): Promise<Buffer> {
  const script = deps.language === 'en-US' ? `Hi, I'm ${name.slice(0, 60)}. Let me tell you how it all began.` : `Halo, saya ${name.slice(0, 60)}. Saya akan menemani percakapan ini. Mari kita mulai dengan satu contoh yang mudah dipahami.`;
  return generateYouTubeVoiceSample(script, voice, delivery, model, deps);
}

export async function generateYouTubeVoiceSample(script: string, voice: YouTubeProductionSettings['voice'], delivery: string, model: string | undefined, deps: Pick<VoiceDependencies, 'createConnection' | 'language'>) {
  if (voice === 'achird') return pcmWav(await synthesizeAchird(script, undefined, 1, deps.language));
  const spoken = await requestVoice(script, `${spokenDirection(deps.language)} Pembawaan karakter: ${delivery.slice(0, 500)}. Jangan menambah kata.`, { ...deps, voice, model, timeoutMs: 40_000 });
  if (!matchesSpokenScript(spokenWords(script), spoken.transcript)) throw SAFE_VOICE_ERROR;
  return pcmWav(spoken.pcm);
}

function pcmWav(pcm: Buffer) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24); header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function requestVoice(script: string | string[], instructions: string, deps: VoiceDependencies, signal?: AbortSignal): Promise<Voiceover> {
  if (signal?.aborted) throw SAFE_VOICE_ERROR;
  const model = deps.model ?? REELS_VOICE_MODEL;
  let connection: VoiceConnection;
  try {
    connection = (deps.createConnection || productionConnection)(model);
  } catch {
    throw SAFE_VOICE_ERROR;
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let responseStarted = false;
    let closeAttempted = false;
    let transcript = '';
    let audioBytes = 0;
    const audioChunks: Buffer[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener('abort', fail);
      closeOnce();
    };

    const closeOnce = () => {
      if (closeAttempted) return;
      closeAttempted = true;
      try { connection.close(); } catch { /* Cleanup must not expose provider errors. */ }
    };

    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(SAFE_VOICE_ERROR);
    };

    const takes: Buffer[] = [];
    let completedBytes = 0;
    let corrected = false;
    const output = { format: { type: 'audio/pcm', rate: SAMPLE_RATE }, voice: deps.voice ?? 'marin' };
    const nextLine = () => {
      if (!Array.isArray(script)) return;
      connection.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user',
        content: [{ type: 'input_text', text: script[takes.length] }] } });
      connection.send({ type: 'response.create', response: { output_modalities: ['audio'] } });
    };
    const succeed = () => {
      if (settled) return;
      const pcm = Buffer.concat(audioChunks, audioBytes);
      if (pcm.length === 0 || pcm.length % 2 !== 0 || transcript.trim().length === 0) {
        fail();
        return;
      }
      if (Array.isArray(script)) {
        if (matchesSpokenScript(spokenWords(script[takes.length]), transcript)) {
          takes.push(pcm);
          completedBytes += pcm.length;
          corrected = false;
        } else if (corrected) { fail(); return; }
        else corrected = true;
        if (takes.length < script.length) {
          audioChunks.length = 0; audioBytes = 0; transcript = '';
          try { nextLine(); } catch { fail(); }
          return;
        }
      }
      settled = true;
      cleanup();
      if (Array.isArray(script)) {
        resolve({ pcm: Buffer.concat(takes), sampleRate: SAMPLE_RATE, transcript: script.join(' '), model,
          sceneDurations: takes.map(take => take.length / (SAMPLE_RATE * BYTES_PER_SAMPLE)) });
      } else resolve({ pcm, sampleRate: SAMPLE_RATE, transcript, model });
    };

    try {
      signal?.addEventListener('abort', fail, { once: true });
      connection.on('session.created', () => {
        if (settled || responseStarted) return;
        responseStarted = true;
        try {
          if (Array.isArray(script)) {
            connection.send({ type: 'session.update', session: { type: 'realtime', audio: { output }, instructions } });
            return;
          }
          connection.send({
            type: 'response.create',
            response: {
              conversation: 'none',
              output_modalities: ['audio'],
              instructions,
              input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: script }] }],
              audio: { output },
            },
          });
        } catch {
          fail();
        }
      });

      let voiceConfirmed = false;
      connection.on('session.updated', event => {
        if (settled || !Array.isArray(script) || voiceConfirmed) return;
        const session = isRecord(event) && event.session;
        const audio = isRecord(session) && session.audio;
        const effective = isRecord(audio) && audio.output;
        if (!isRecord(effective) || effective.voice !== deps.voice) { fail(); return; }
        voiceConfirmed = true;
        try {
          if (deps.referencePcm?.length) connection.send({ type: 'conversation.item.create', item: {
            type: 'message', role: 'user', content: [{ type: 'input_audio', audio: deps.referencePcm.subarray(0, 8 * SAMPLE_RATE * BYTES_PER_SAMPLE).toString('base64') }],
          } });
          nextLine();
        } catch { fail(); }
      });

      connection.on('response.output_audio.delta', (event) => {
        if (settled || !isRecord(event)) return;
        const chunk = safeBase64Buffer(event.delta);
        if (!chunk || chunk.length === 0 || audioBytes + chunk.length + completedBytes > takeLimit(deps)) {
          fail();
          return;
        }
        audioBytes += chunk.length;
        audioChunks.push(chunk);
      });

      connection.on('response.output_audio_transcript.delta', (event) => {
        if (settled || !isRecord(event) || typeof event.delta !== 'string') return;
        if (transcript.length + event.delta.length > 5000) {
          fail();
          return;
        }
        transcript += event.delta;
      });

      connection.on('response.output_audio_transcript.done', (event) => {
        if (settled || !isRecord(event) || typeof event.transcript !== 'string') return;
        if (event.transcript.length > 5000) { fail(); return; }
        transcript = event.transcript;
      });

      connection.on('response.done', (event) => {
        if (settled) return;
        if (isRecord(event) && isRecord(event.response) && (event.response.usage || event.response.status === 'completed')) {
          recordYouTubeUsage('voice', model, event.response.usage, typeof event.response.id === 'string' ? event.response.id : undefined);
        }
        if (!isRecord(event) || !isRecord(event.response) || event.response.status !== 'completed') {
          fail();
          return;
        }
        succeed();
      });

      connection.on('error', fail);
      connection.socket.on('error', fail);
      connection.socket.on('close', () => {
        if (!settled) fail();
      });
      if (!signal) timer = setTimeout(fail, deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    } catch {
      fail();
    }
  });
}
