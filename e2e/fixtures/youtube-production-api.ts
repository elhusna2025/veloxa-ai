import { dawnwrittenChannelId } from '../../src/lib/dawnwritten-story';
import { parseYouTubeScript } from '../../src/lib/youtube-script-import';
import type { YouTubeProduction } from '../../src/lib/youtube-production';
// Browser fixture only. No Firebase sessions, paid AI calls or external writes.
const requestedState = new URLSearchParams(location.search).get('state') || 'empty';
const state = ['retry', 'audio', 'render', 'merge'].includes(requestedState) ? 'producing' : requestedState;
const narration = 'Mari kita pahami langkah pertama dengan contoh sederhana agar setiap orang mengetahui alasan dan tujuan sebelum mencoba cara yang sama pada kegiatan usaha mereka sendiri hari ini.';
const characters = Array.from({ length: 5 }, (_, index) => ({ id: `actor_${index + 1}`, name: ['Rani', 'Budi', 'Mira', 'Doni', 'Sari'][index], appearance: 'Rambut pendek, kemeja biru, usia sekitar tiga puluh tahun.', voice: ['cedar', 'coral', 'ash', 'sage', 'shimmer'][index], delivery: 'Hangat dan tenang.' }));
const item = { thumbnails: { options: [null, null] as (string | null)[], selected: null as string | null }, aiUsage: { partial: true, stages: { images: { calls: 1, usd: .035, unpriced: 0, input: 100, output: 1100, characters: 0 } } }, id: '00000000-0000-4000-8000-000000000001', revision: 1, state,
  settings: { kind: 'video', minutes: 15, topic: 'Mengelola catatan usaha melalui percakapan lima pemeran.', direction: '', voice: 'marin', delivery: 'Hangat', characters },
  outline: { title: 'Catatan Usaha yang Lebih Terarah', description: 'Contoh ilustratif.', chapters: ['Mulai dari satu catatan'] },
  blocks: [{ index: 0, chapter: 'Mulai dari satu catatan', scenes: Array.from({ length: 4 }, (_, index) => ({ title: 'Mulai dari catatan usaha', supporting: 'Pahami manfaat lewat contoh sederhana.', narration, visual: 'Pengelola usaha memeriksa catatan transaksi.', characterIds: ['actor_1'], lines: [{ speakerId: 'actor_' + (index + 1), text: narration }] })) }],
  progress: { images: ['audio','render','merge'].includes(requestedState) ? 60 : requestedState === 'cancelled' ? 10 : requestedState === 'producing' ? 2 : 0, audio: ['render','merge'].includes(requestedState) ? 15 : 0, rendered: requestedState === 'merge' ? 60 : requestedState === 'render' ? 2 : 0, characters: 5, attempts: requestedState === 'retry' ? 3 : 0, working: requestedState !== 'retry', checkedAt: Date.now() },
  ...(requestedState === 'retry' ? { retryAt: Date.now() + 60000 } : {}),
  portraits: characters.map(actor => actor.id), completedScenes: 0, createdAt: 1, updatedAt: 1, durationSeconds: 900 };
let failedOpen = false;
let imported: YouTubeProduction | undefined;
export async function veloxaApi(path: string, init?: RequestInit) {
  if (path.includes('/media/')) return { ready: true };
  if (requestedState === 'documentary') {
    const text = 'In a warehouse in Virginia, a man has just bought a hundred cases of wine. The entire order comes to two hundred dollars.';
    const production = { ...item, state: 'script_review', settings: { ...item.settings, language: 'en-US', minutes: 1, characters: [] },
      blocks: [{ ...item.blocks[0], scenes: item.blocks[0].scenes.map(s => ({ ...s, narration: text,
        lines: [{ speakerId: 'narrator', text }], visual: 'Ilustrasikan isi narasi berikut.', characterIds: [] })) }] };
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      if (body.action !== 'approve_documentary' || !body.confirmed) throw new Error('Incorrect media approval');
      return { production: { ...production, state: 'attention', documentary3d: true, animation3d: true, documentaryVersion: 2,
        shotReview: { checked: 8, total: 8, changes: [{index: 2, lens: 1, variant: 2}], similar: [4] },
        sceneFrames: [375, 375, 375, 375], progress: { ...item.progress, images: 2, audio: 1 } } };
    }
    return { defaults: { channelId: dawnwrittenChannelId, language: 'en-US' }, productions: [production] };
  }
  if (requestedState === 'history') {
    const history = Array.from({ length: 17 }, (_, i) => ({
      id: '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
      title: i === 16 ? 'A Quiet Winter in Virginia' : 'Kisah usaha ' + (i + 1),
      createdAt: Date.UTC(2026, 11, 14 - i), state: 'ready', minutes: 15,
    }));
    const selected = history.find(row => path.includes(row.id));
    const row = selected ?? history[0];
    const production = { ...item, ...row, outline: { ...item.outline, title: row.title }, settings: { ...item.settings, characters: [] } };
    if (selected) {
      await new Promise(resolve => setTimeout(resolve, 200));
      if (!failedOpen) { failedOpen = true; throw new Error('Offline'); }
      return { production };
    }
    if (!path.includes('history=1')) throw new Error('Missing history flag');
    return { history, productions: [production] };
  }
  if (init?.method === 'POST') {
    const body = JSON.parse(String(init.body));
    if (body.action === 'opening_sample') return { name: 'opening-' + 'a'.repeat(64) + '.wav' };
    if (body.action === 'review_translation') return { scenes: ['Saat fajar menyingsing, keputusan itu sudah dibuat.'] };
    if (body.action === 'thumbnail' || body.action === 'select_thumbnail') {
      if (body.action === 'thumbnail') item.thumbnails.options[body.slot] = crypto.randomUUID();
      else item.thumbnails.selected = body.id;
      item.revision++;
      return { production: structuredClone(item) };
    }
    if (body.settings?.story && body.sourceId === item.id && body.settings.minutes === 2) {
      return { production: { ...item, id: body.id, settings: body.settings, state: 'ready', episodeSeconds: [81, 84],
        blocks: [item.blocks[0], { ...item.blocks[0], index: 1, chapter: 'Panen pertama' }] } };
    }
    if (body.scriptText) {
      const blocks = parseYouTubeScript(body.scriptText, body.settings.characters);
      imported = { id: body.id, settings: body.settings, state: 'script_review', scriptSource: 'imported', revision: 1, blocks,
        outline: { title: body.settings.topic, description: '', chapters: blocks.map(block => block.chapter) },
        completedScenes: 0, createdAt: 1, updatedAt: 1 };
      return { production: imported };
    }
    if (imported && body.action === 'edit') {
      imported.blocks[body.index].scenes = body.block.scenes;
      imported.revision++;
      return { production: imported };
    }
    if (body.action === 'resume' && item.state === 'cancelled') {
      item.state = 'producing';
      item.revision++;
      return { production: { ...item } };
    }
    if (body.action === 'suggest_edit') {
      const proposal = structuredClone(item.blocks[body.index]);
      proposal.scenes[0].title = 'Pembukaan baru dari AI';
      return { proposal };
    }
    if (body.action === 'edit') item.blocks[body.index].scenes = body.block.scenes;
    return { production: item };
  }
  if (path.includes(item.id)) return { production: item };
  if (state === 'clips') {
    const names = ['Modal awal', 'Panen pertama'];
    return { productions: [{ ...item, state: 'ready', settings: { ...item.settings, minutes: 2 },
      openingFrames: 25, durationSeconds: 5, sceneFrames: [50, 50],
      blocks: names.map((chapter, index) => ({ index, chapter, scenes: [{ ...item.blocks[0].scenes[0], narration: chapter }] })) }] };
  }
  if (state === 'ready') {
    const headings = ['Bengkel keluarga', 'Kebakaran di pabrik', 'Membangun kembali'];
    return { productions: [{ ...item, settings: { ...item.settings, minutes: 3, genre: 'true_story' }, openingFrames: 150, durationSeconds: 148,
      blocks: headings.map((chapter, index) => ({ ...item.blocks[0], chapter, index, scenes: [item.blocks[0].scenes[0]] })),
      sceneFrames: [990, 1250, 1310] }] };
  }
  if (state !== 'empty') item.blocks = Array.from({ length: 15 }, (_, index) => ({ ...item.blocks[0], index }));
  return { productions: state === 'empty' ? [] : [item] };
}
export function youtubeUploadApi() { return { permission: async () => ({ connection: null, canUpload: false, uploadStorageReady: false }), list: async () => ({ operations: [] }) }; }
export function startMobileAwareOAuth() { throw new Error('OAuth is unavailable in this local fixture.'); }
export function verifiedGoogleAuthorization() { throw new Error('External navigation disabled in fixture'); }
export function youtubeUploadReturnKey(id: string) { return id; }
