import { documentaryFoley } from './documentary-foley';
import { filmStyleSchema, filmPlanSchema, storyboard } from '../dawnwritten-story';
import { planDawnwrittenFilm } from './youtube-production-agent';
import { renderFilmShot, finishFilm } from './dawnwritten-render';
import { dawnwrittenChannelId, mixShort, type ShortTracks } from './dawnwritten-short';
import { documentaryScore } from './documentary-score';
import { reviewShots } from './documentary-review';
import { planDocumentary, reviewedPlan, type DirectedShot } from '../documentary-direction';
import { directedPartFrames, joinDocumentaryParts, partFrames, renderDocumentaryClip } from './documentary-render';
import { documentaryName, animationName, completeAnimation, type AnimationPack } from './youtube-animation';
import { withYouTubeUsage } from './youtube-production-usage';
import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { adminBucket, adminDb } from './firebase';
import { requireWorkspace, workspaceIdSchema } from './auth';
import { resolveBusinessContext } from './business-contexts';
import { resolveAdminModels } from './admin-settings';
import { DEFAULT_CONTENT_MODELS, MAX_YOUTUBE_VIDEO_MINUTES } from '../admin-settings';
import { effectiveWorkspacePlan, isFreeTrialExpired } from '../subscription';
import { generationPolicy, reserveGenerationAttempt, youtubeMaxMinutesPolicy } from './generation-policy';
import { youtubeConfigForWorkspace } from './youtube-config';
import { ApiError, errorResponse, noStoreJson, readJson } from './http';
import { chapterShorts, storySources } from '../youtube-chapter-shorts';
import { productionResources, supportsDawnwrittenClips, productionSummary, youtubeProductionSettings, youtubeVoiceSchema, youtubeBlockSchema, youtubeNarratorDelivery, youtubeOpeningFrames, validateScriptBlock, validateCast, youtubeSceneLocation, type YouTubeProduction, type YouTubeOutline, type YouTubeScriptBlock } from '../youtube-production';
import { importPacingIssue, parseYouTubeScript } from '../youtube-script-import';
import type { BrandProfile } from '../veloxa-types';
import { translateYouTubeReview, createYouTubeThumbnail, planYouTubeVideo, writeYouTubeBlock, suggestYouTubeScriptRevision, createYouTubeCharacter, createYouTubePhoto, youtubeShotContext } from './youtube-production-agent';
import { saveYouTubeThumbnail } from './youtube-thumbnail-storage';
import { retakeAchirdRate } from './youtube-indonesian-voice';
import { paceYouTubeSpeech } from './youtube-speech-pacing';
import { generateYouTubeVoiceSample, generateYouTubeNarration, generateDialogueVoiceover, generateCharacterVoiceSample } from './reels-voice';
import { dawnwrittenOpening, dawnwrittenNarration, mixScore } from './dawnwritten';
import { composeYouTubeFrame, masterYouTubeNarration, renderYouTubeOpening, renderYouTubeClosing, renderYouTubeScene, remuxYouTubeVideo, normalizeYouTubeSceneAudio, longFormBlockFrames, YOUTUBE_CLOSING_FRAMES, sceneFrameCounts, YOUTUBE_LAYOUT_VERSION } from './youtube-production-renderer';

// Development end-to-end runs use an isolated queue so a deployed older worker
// cannot claim a new-format script before that worker has been upgraded.
const collection = process.env.NODE_ENV === 'development' && process.env.VELOXA_YOUTUBE_QA_QUEUE === 'isolated'
  ? 'private_youtube_productions_qa' : 'private_youtube_productions';
const idle = Number.MAX_SAFE_INTEGER;
const scopeSchema = z.object({ workspaceId: workspaceIdSchema, businessId: z.string().regex(/^(primary|b_[a-f0-9-]{36})$/) });

type Scope = z.infer<typeof scopeSchema>;
type Ref = FirebaseFirestore.DocumentReference;
type SourcePart = { texts: string[]; motion?: { name: string; frames: number }[] };
const sourcePartRef = (ref: Ref, index: number) => ref.collection('sources').doc(String(index));
type Job = Omit<YouTubeProduction, 'blocks'> & { ownerUid: string; workspaceId: string; businessId: string; brand: BrandProfile;
  models: { scriptModel: string; imageModel: string; voiceModel: string }; fingerprint: string; scriptIndex: number;
  sourceId?: string;
  documentaryPart?: number;
  documentaryFingerprints?: string[];
  dawnwritten3d?: boolean; narratorRate?: number; portraitIndex: number; imageIndex: number; audioIndex: number; renderIndex: number; totalFrames: number; sceneCounts?: number[]; narratorReferenceScene?: number; narrativeComposition?: boolean; burnInEnglishCaptions?: boolean; cinematicClosing?: boolean;
  importQuotaPending?: boolean; nextRunAt: number; attempts: number; lease: { id: string; until: number } | null; sourceGeneration?: string; characterVersions?: Record<string, number>;
  stoppedFrom?: Exclude<YouTubeProduction['state'], 'cancelled' | 'ready'>;
  shortTracks?: ShortTracks;
  animationPack?: AnimationPack | null;
  suggestEditCount?: number;
  suggestEditLease?: { id: string; until: number } | null;
  thumbnailCount?: number;
  lastFailure?: { phase: string; code: string; status: number | null; at: number; unit?: number; layoutVersion?: number; nextSpeakingRate?: number } };
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const key = (scope: Scope, uid: string, id: string) => `${digest([scope.workspaceId, scope.businessId, uid])}_${id}`;
const mediaPath = (ref: Ref, name: string) => `private-youtube-productions/${ref.id}/${name}`;
const object = (ref: Ref, name: string) => adminBucket().file(mediaPath(ref, name));
function characterMediaName(job: Pick<Job, 'characterVersions'>, id: string, extension: 'jpg' | 'wav') {
  return `${id}-v${job.characterVersions?.[id] ?? 1}.${extension}`;
}
const blockRef = (ref: Ref, index: number) => ref.collection('blocks').doc(String(index).padStart(3, '0'));
const sceneRef = (ref: Ref, index: number) => ref.collection('scenes').doc(String(index).padStart(4, '0'));
type Dependencies = {
  authorize?: typeof requireWorkspace; allowWorkspace?: (workspaceId: string) => boolean; models?: typeof resolveAdminModels;
  filmPlan?: typeof planDawnwrittenFilm; reserve?: typeof reserveGenerationAttempt; plan?: typeof planYouTubeVideo; script?: typeof writeYouTubeBlock; suggest?: typeof suggestYouTubeScriptRevision;
};
async function save(ref: Ref, name: string, bytes: Buffer, contentType: string) {
  await object(ref, name).save(bytes, { resumable: false, timeout: 30_000, metadata: { contentType, cacheControl: 'private, no-store' } });
}
async function bytes(ref: Ref, name: string, max = 20 * 1024 * 1024) {
  const file = object(ref, name), [metadata] = await file.getMetadata();
  if (Number(metadata.size) > max) throw new Error('Media produksi terlalu besar.');
  const [value] = await file.download({ validation: 'crc32c' }); return value;
}
async function dto(ref: Ref, job: Job): Promise<YouTubeProduction> {
  const scripts = await ref.collection('blocks').orderBy('index').get();
  return { ...(job.thumbnailSubmitted ? { thumbnailSubmitted: true } : {}), ...(job.thumbnails ? { thumbnails: job.thumbnails } : {}), ...(job.aiUsage ? { aiUsage: job.aiUsage } : {}), id: job.id, revision: job.revision, settings: job.settings, state: job.state,
    ...(job.episodeSeconds ? { episodeSeconds: job.episodeSeconds } : {}),
    ...(job.reusedMotion ? { reusedMotion: true } : {}),
    ...(job.scriptSource ? { scriptSource: job.scriptSource } : {}), ...(job.outline ? { outline: job.outline } : {}), blocks: scripts.docs.map(doc => doc.data() as YouTubeScriptBlock),
    ...(job.filmStyle ? { filmStyle: job.filmStyle, filmPlan: job.filmPlan } : {}),
    ...(job.shortFilm ? { shortFilm: job.shortFilm } : {}),
    ...(job.documentary3d ? { documentary3d: true } : {}),
    ...(job.cinematicDetails ? { cinematicDetails: true } : {}),
    ...(job.shotReview ? { shotReview: job.shotReview } : {}),
    ...(job.documentaryVersion === 2 ? { documentaryVersion: 2 } : {}),
    ...(job.animation3d ? { animation3d: true } : {}),
    ...(job.state === 'script_review' && completeAnimation(job.animationPack, job.sceneCounts) ? { animationAvailable: true } : {}),
    completedScenes: job.renderIndex, createdAt: job.createdAt, updatedAt: job.updatedAt,
    ...(job.timedLongForm ? { timedLongForm: true } : {}),
    progress: { images: job.imageIndex, audio: job.audioIndex, rendered: job.renderIndex, characters: job.portraitIndex,
      attempts: job.attempts, working: Boolean(job.lease && job.lease.until > Date.now()), checkedAt: Date.now() },
    ...(job.retryAt ? { retryAt: job.retryAt } : {}), ...(job.message ? { message: job.message } : {}),
    ...(job.durationSeconds ? { durationSeconds: job.durationSeconds } : {}), ...(job.videoBytes ? { videoBytes: job.videoBytes } : {}),
    ...(job.sceneFrames ? { sceneFrames: job.sceneFrames } : {}),
    ...(job.openingFrames ? { openingFrames: job.openingFrames } : {}),
    portraits: job.settings.characters.slice(0, job.portraitIndex).map(actor => actor.id) };
}
async function access(request: Request, deps: Dependencies = {}) {
  const params = new URL(request.url).searchParams;
  const scope = scopeSchema.parse({ workspaceId: params.get('workspaceId'), businessId: params.get('businessId') });
  const allowed = deps.allowWorkspace ? deps.allowWorkspace(scope.workspaceId) : (process.env.YOUTUBE_STUDIO_ENABLED === 'true' || Boolean(youtubeConfigForWorkspace(scope.workspaceId)));
  if (!allowed) throw new ApiError(403, 'Studio video YouTube belum diaktifkan untuk workspace ini.', 'youtube_studio_disabled');
  const actor = await (deps.authorize ?? requireWorkspace)(request, scope.workspaceId, true);
  if (actor.workspace.ownerUid !== actor.user.uid) throw new ApiError(403, 'Studio YouTube tersedia untuk pemilik workspace.');
  await resolveBusinessContext(actor.ref, actor.workspace, scope.businessId);
  return { ...scope, actor };
}
function channelLanguageRef(context: Awaited<ReturnType<typeof access>>, channelId: string | null) {
  return context.actor.ref.collection('youtube_language_preferences').doc(digest([context.businessId, channelId]));
}
async function studioLanguage(context: Awaited<ReturnType<typeof access>>) {
  const channel = (await context.actor.ref.collection('private_youtube_connections').doc(context.businessId).get()).data();
  const channelId: string | null = channel?.channelId ?? null;
  const saved = (await channelLanguageRef(context, channelId).get()).data();
  const language = saved?.language ?? (channel?.handle?.toLowerCase() === '@dawnwritten' || channelId === dawnwrittenChannelId ? 'en-US' : 'id-ID');
  return { channelId, language, voice: saved?.voice ?? null };
}
async function cachedReview<T extends { scenes: string[] } | { name: string }>(ref: Ref, generate: () => Promise<T>) {
  const token = randomUUID();
  const previous = await ref.firestore.runTransaction(async tx => {
    const entry = (await tx.get(ref)).data();
    if (entry?.result) return entry.result as T;
    if (entry?.until > Date.now()) throw new ApiError(409, 'Permintaan yang sama sedang dikerjakan. Coba kembali sebentar lagi.');
    tx.set(ref, { token, until: Date.now() + 180_000 });
    return null;
  });
  if (previous) return previous;
  let result: T | undefined;
  try {
    result = await generate();
    return result;
  } finally {
    await ref.firestore.runTransaction(async tx => {
      if ((await tx.get(ref)).data()?.token !== token) return;
      if (result) tx.set(ref, { result });
      else tx.delete(ref);
    });
  }
}
async function owned(request: Request, rawId: string, deps: Dependencies = {}) {
  const id = z.uuid().parse(rawId), context = await access(request, deps);
  const ref = context.actor.ref.firestore.collection(collection).doc(key(context, context.actor.user.uid, id));
  const job = (await ref.get()).data() as Job | undefined;
  if (!job || job.ownerUid !== context.actor.user.uid) throw new ApiError(404, 'Produksi video tidak ditemukan.');
  return { ref, job, context };
}
async function checkProductionGuard(tx: FirebaseFirestore.Transaction, guard: Ref, ref: Ref) {
  const activeKey = (await tx.get(guard)).data()?.jobKey;
  if (typeof activeKey !== 'string' || activeKey === ref.id) return;
  const active = (await tx.get(ref.firestore.collection(collection).doc(activeKey))).data() as Job | undefined;
  if (active && !['ready', 'cancelled'].includes(active.state)) throw new ApiError(409, 'Selesaikan atau hentikan produksi sebelumnya terlebih dahulu.');
}
function resumeStage(job: Job): YouTubeProduction['state'] {
  if (job.state === 'cancelled' && job.stoppedFrom && job.stoppedFrom !== 'attention') return job.stoppedFrom;
  if (!job.outline || (job.sourceId && job.scriptIndex === 0)) return 'planning';
  if (job.scriptIndex < job.settings.minutes) return 'scripting';
  // Older stopped drafts have no saved stage. Preserve approval gates unless a
  // media checkpoint proves the owner already started that phase.
  if (job.state === 'cancelled' && !job.stoppedFrom && !job.imageIndex && !job.audioIndex && !job.renderIndex) {
    if (!job.portraitIndex) return 'script_review';
    if (job.portraitIndex === job.settings.characters.length) return 'character_review';
  }
  return job.portraitIndex < job.settings.characters.length ? 'characters' : 'producing';
}
export async function youtubeProductionApi(request: Request, rawId?: string, deps: Dependencies = {}) {
  try {
    if (request.method === 'GET') {
      if (rawId) { const { ref, job } = await owned(request, rawId, deps); return noStoreJson({ production: await dto(ref, job) }); }
      const context = await access(request, deps);
      const prefix = digest([context.workspaceId, context.businessId, context.actor.user.uid]) + ':';
      const planId = effectiveWorkspacePlan(context.actor.workspace);
      // listKey is already newest first, with the production ID as a stable tie-breaker.
      const scoped = context.actor.ref.firestore.collection(collection).orderBy('listKey').startAt(prefix).endAt(prefix + '\uf8ff');
      const history = new URL(request.url).searchParams.get('history') === '1';
      const [docs, defaults, ytPolicy] = await Promise.all([
        history
          ? scoped.select('id', 'state', 'createdAt', 'settings.topic', 'settings.minutes', 'settings.story', 'outline.title', 'shortFilm.seconds').get()
          : scoped.limit(8).get(), // Legacy clients and Cinematic Studio ask for recent complete scripts.
        studioLanguage(context),
        youtubeMaxMinutesPolicy(context.actor.ref, context.workspaceId, planId),
      ]);
      const maxMinutes = ytPolicy.source === 'plan' && context.actor.workspace.subscriptionPlanId === undefined
        ? MAX_YOUTUBE_VIDEO_MINUTES
        : (ytPolicy.maxMinutes ?? MAX_YOUTUBE_VIDEO_MINUTES);
      if (history) {
        const summaries = docs.docs.map(doc => productionSummary(doc.data() as Job));
        const latest = await docs.docs[0]?.ref.get();
        const job = latest?.data() as Job | undefined;
        const productions = latest && job?.ownerUid === context.actor.user.uid ? [await dto(latest.ref, job)] : [];
        return noStoreJson({ defaults, maxMinutes, history: summaries, productions });
      }
      return noStoreJson({ defaults, maxMinutes, productions: await Promise.all(docs.docs.map(doc => dto(doc.ref, doc.data() as Job))) });
    }
    if (!rawId) {
      const context = await access(request, deps);
      const input = z.object({ id: z.uuid(), sourceId: z.uuid().optional(), channelId: z.string().regex(/^UC[A-Za-z0-9_-]{22}$/).nullable().optional(), settings: youtubeProductionSettings, filmStyle: filmStyleSchema.optional(), scriptText: z.string().min(1).max(480000).optional() }).strict().parse(await readJson(request, 2 * 1024 * 1024));
      if ((input.settings.story && (input.filmStyle || input.scriptText)) || (input.sourceId && !input.settings.story))
        throw new ApiError(400, 'Untuk seri Shorts, gunakan topik atau video yang sudah selesai.');
      if (input.filmStyle && (input.channelId !== dawnwrittenChannelId || !input.settings.language ||
          input.settings.kind !== 'short' || input.settings.characters.length || input.scriptText || input.settings.genre !== 'fiction'))
        throw new ApiError(400, 'Pilih film fiksi satu menit di channel Dawnwritten.');
      if (new Set(input.settings.characters.map(actor => actor.id)).size !== input.settings.characters.length) throw new ApiError(400, 'ID karakter harus unik.');
      let imported: YouTubeScriptBlock[] | undefined;
      if (input.scriptText !== undefined) {
        try { imported = parseYouTubeScript(input.scriptText, input.settings.characters, input.settings.kind); }
        catch (error) { throw new ApiError(400, (error as Error).message); }
        if (imported.length !== input.settings.minutes) throw new ApiError(400, 'Jumlah menit dalam naskah harus sesuai durasi produksi.');
      }
      const { context: business } = await resolveBusinessContext(context.actor.ref, context.actor.workspace, context.businessId);
      if (!business.brand.businessName) throw new ApiError(409, 'Simpan profil bisnis sebelum membuat video.');
      const planId = effectiveWorkspacePlan(context.actor.workspace);
      const [policy, ytPolicy] = await Promise.all([
        generationPolicy(context.actor.ref, context.workspaceId, planId),
        youtubeMaxMinutesPolicy(context.actor.ref, context.workspaceId, planId),
      ]);
      if (policy.mode !== 'development' && policy.dailyLimit !== null && isFreeTrialExpired(context.actor.workspace)) {
        throw new ApiError(402, 'Masa uji coba gratis telah berakhir. Aktifkan paket berbayar untuk melanjutkan.', 'trial_expired');
      }
      const effectiveMaxMinutes = ytPolicy.source === 'plan' && context.actor.workspace.subscriptionPlanId === undefined
        ? null
        : ytPolicy.maxMinutes;
      if (effectiveMaxMinutes !== null && productionResources(input.settings).minutes > effectiveMaxMinutes) {
        const message = ytPolicy.source === 'workspace'
          ? `Durasi maksimal video YouTube untuk workspace ini adalah ${effectiveMaxMinutes} menit.`
          : `Durasi maksimal paket saat ini adalah ${effectiveMaxMinutes} menit.`;
        throw new ApiError(403, message, 'youtube_duration_exceeds_plan');
      }
      const ref = context.actor.ref.firestore.collection(collection).doc(key(context, context.actor.user.uid, input.id));
      // Resolve the source under this owner and business. Never accept client media paths or narration.
      let sourceOutline: YouTubeOutline | undefined;
      let sourceParts: SourcePart[] = [];
      if (input.sourceId) {
        const parent = ref.firestore.collection(collection).doc(key(context, context.actor.user.uid, input.sourceId));
        const film = (await parent.get()).data() as Job | undefined;
        if (!film || film.state !== 'ready' || film.settings.kind !== 'video' || film.ownerUid !== context.actor.user.uid ||
          film.workspaceId !== context.workspaceId || film.businessId !== context.businessId)
          throw new ApiError(404, 'Film sumber tidak tersedia.');
        const blocks = (await parent.collection('blocks').orderBy('index').get()).docs.map(d => d.data() as YouTubeScriptBlock);
        const parts = storySources(chapterShorts({ ...film, blocks }), effectiveMaxMinutes ?? 120, film.animation3d);
        if (parts.length !== input.settings.minutes) throw new ApiError(409, 'Jumlah Part berubah. Buka ulang film sumber.');
        input.settings = youtubeProductionSettings.parse({ ...film.settings, kind: 'short', story: true, minutes: parts.length });
        sourceOutline = { title: (film.outline?.title ?? film.settings.topic).slice(0, 80) + ' · Shorts',
          description: film.outline?.description ?? '', chapters: parts.map(p => p.title) };
        const motion = film.animation3d && (film.documentary3d || completeAnimation(film.animationPack, film.sceneCounts));
        let offset = 0;
        sourceParts = parts.map(({ texts }) => {
          if (!motion) return { texts };
          // Select chronological shots, retaining the narration of every source scene.
          const start = offset;
          offset += texts.length;
          const count = Math.min(texts.length, 12);
          const boundaries = Array.from({ length: count + 1 }, (_, i) => Math.floor(i * texts.length / count));
          const shots = boundaries.slice(0, count).map((from, i) => {
            const index = start + (i === count - 1 ? texts.length - 1 : from);
            return film.documentary3d ? { name: documentaryName(index, film.documentaryVersion), frames: film.sceneFrames![index] }
              : { name: animationName(film.animationPack!, index), frames: film.animationPack!.frames[index] };
          });
          return { texts: shots.map((_, i) => texts.slice(boundaries[i], boundaries[i + 1]).join(' ')), motion: shots };
        });
      }
      const fingerprint = digest(input);
      const models = { ...DEFAULT_CONTENT_MODELS, ...await (deps.models ?? resolveAdminModels)(ref.firestore, context.workspaceId) };
      const guard = context.actor.ref.collection('youtube_production_guards').doc(context.businessId);
      const job = await ref.firestore.runTransaction(async tx => {
        const current = (await tx.get(ref)).data() as Job | undefined;
        if (current) { if (current.fingerprint !== fingerprint) throw new ApiError(409, 'ID produksi sudah digunakan untuk topik berbeda.'); return current; }
        if (!imported) await checkProductionGuard(tx, guard, ref);
        if (input.channelId !== undefined && input.settings.language) {
          const connection = (await tx.get(context.actor.ref.collection('private_youtube_connections').doc(context.businessId))).data();
          if ((connection?.channelId ?? null) !== input.channelId) throw new ApiError(409, 'Channel tujuan berubah. Muat ulang Studio sebelum menyimpan.');
          if (!input.filmStyle) tx.set(channelLanguageRef(context, input.channelId), { language: input.settings.language, voice: input.settings.voice });
        }
        const now = Date.now();
        const job: Job = { id: input.id, workspaceId: context.workspaceId, businessId: context.businessId, ownerUid: context.actor.user.uid,
          ...(input.filmStyle ? { filmStyle: input.filmStyle } : {}), brand: business.brand, settings: input.settings, models, narrativeComposition: true, aiUsage: { partial: false, stages: {} }, fingerprint, revision: 1, state: 'planning',
          scriptIndex: 0, portraitIndex: 0, imageIndex: 0, audioIndex: 0, renderIndex: 0, totalFrames: 0, sceneCounts: [],
          completedScenes: 0, createdAt: now, updatedAt: now, nextRunAt: now, attempts: 0, lease: null };
        if (sourceOutline && input.sourceId) {
          job.sourceId = input.sourceId;
          job.outline = sourceOutline;
          if (sourceParts[0].motion) job.reusedMotion = true;
          sourceParts.forEach((part, index) => tx.create(sourcePartRef(ref, index), part));
        }
        if (imported) {
          job.scriptSource = 'imported';
          job.importQuotaPending = true;
          job.state = 'script_review';
          job.nextRunAt = idle;
          job.outline = { title: input.settings.topic, description: '', chapters: imported.map(block => block.chapter) };
          job.scriptIndex = imported.length;
          job.sceneCounts = imported.map(block => block.scenes.length);
          for (const block of imported) tx.create(blockRef(ref, block.index), block);
        } else {
          tx.set(guard, { jobKey: ref.id });
        }
        tx.create(ref, { ...job, listKey: `${digest([context.workspaceId, context.businessId, context.actor.user.uid])}:${String(9_999_999_999_999 - now).padStart(13, '0')}:${input.id}` });
        tx.set(context.actor.ref.collection('youtube_production_quotas').doc(input.id), { state: 'generating' });
        return job;
      });
      return noStoreJson({ production: await dto(ref, job) });
    }
    const { ref, context, job } = await owned(request, rawId, deps);
    const input = z.discriminatedUnion('action', [
      z.object({ action: z.literal('opening_sample'), revision: z.number().int() }).strict(),
      z.object({ action: z.literal('review_translation'), revision: z.number().int(), index: z.number().int().min(0).max(119) }).strict(),
      z.object({ action: z.literal('thumbnail'), slot: z.union([z.literal(0), z.literal(1)]), expected: z.uuid().nullable(), note: z.string().trim().max(1000) }).strict(),
      z.object({ action: z.literal('select_thumbnail'), id: z.uuid() }).strict(),
      z.strictObject({ action: z.literal('edit_film'), revision: z.number().int(), plan: filmPlanSchema }),
      z.object({ action: z.literal('save_shot_notes'), revision: z.number().int(),
        notes: z.array(z.string().trim().max(250)).min(1).max(60) }).strict(),
      z.object({ action: z.literal('process') }).strict(),
      z.object({ action: z.enum(['approve_film', 'approve_documentary', 'approve_3d', 'approve_script', 'approve_characters', 'stop', 'resume', 'retry_now']), revision: z.number().int(), confirmed: z.literal(true) }).strict(),
      z.object({ action: z.literal('suggest_edit'), revision: z.number().int(), index: z.number().int().min(0).max(119),
        note: z.string().trim().min(1).max(2000), block: youtubeBlockSchema }).strict(),
      z.object({ action: z.literal('edit'), revision: z.number().int(), index: z.number().int().min(0).max(119), block: youtubeBlockSchemaForEdit() }).strict(),
      z.object({ action: z.literal('revise_character'), revision: z.number().int(), characterId: z.string().regex(/^actor_[1-5]$/), appearance: z.string().trim().min(15).max(1000), voice: youtubeVoiceSchema, delivery: z.string().trim().max(500), confirmed: z.literal(true) }).strict(),
    ]).parse(await readJson(request));
    if ((job.shortFilm || job.filmStyle) && !['edit_film', 'save_shot_notes', 'approve_film', 'process', 'stop', 'resume', 'retry_now'].includes(input.action))
      throw new ApiError(409, 'Film pendek memakai paket adegan dan musik yang sudah ditinjau.');
    if (input.action === 'opening_sample' || input.action === 'review_translation') {
      if (job.state !== 'script_review' || input.revision !== job.revision) throw new ApiError(409, 'Muat ulang naskah tersimpan sebelum meninjaunya.');
      const block = (await blockRef(ref, input.action === 'opening_sample' ? 0 : input.index).get()).data() as YouTubeScriptBlock | undefined;
      if (!block?.scenes.length) throw new ApiError(404, 'Bagian naskah tidak ditemukan.');
      if (input.action === 'review_translation') {
        if (job.settings.language !== 'en-US') throw new ApiError(400, 'Naskah ini sudah berbahasa Indonesia.');
        const cached = ref.collection('review_translations').doc(digest([job.models.scriptModel, block.scenes.map(s => s.narration)]));
        return noStoreJson(await cachedReview(cached, async () => ({
          scenes: await withYouTubeUsage(ref, () => translateYouTubeReview(block, job.models.scriptModel)),
        })));
      }
      const lines = block.scenes.flatMap(scene => scene.lines);
      const first = lines[0];
      const speaker = job.settings.characters.find(actor => actor.id === first.speakerId);
      const change = lines.findIndex(line => line.speakerId !== first.speakerId);
      const words = lines.slice(0, change < 0 ? lines.length : change).map(line => line.text).join(' ').split(/\s+/u);
      const opening = words.slice(0, 52).join(' ');
      const boundary = Math.max(opening.lastIndexOf('. '), opening.lastIndexOf('? '), opening.lastIndexOf('! '));
      const script = words.length > 52 && boundary > opening.length / 2 ? opening.slice(0, boundary + 1) : opening;
      const voice = speaker?.voice ?? job.settings.voice, delivery = speaker?.delivery ?? youtubeNarratorDelivery(job.settings);
      const name = 'opening-' + digest([script, voice, delivery, job.settings.language, job.models.voiceModel]) + '.wav';
      return noStoreJson(await cachedReview(ref.collection('opening_samples').doc(name), async () => {
        if ((await object(ref, name).exists())[0]) return { name };
        const sample = await withYouTubeUsage(ref, () => generateYouTubeVoiceSample(script, voice, delivery, job.models.voiceModel, { language: job.settings.language }));
        await save(ref, name, sample, 'audio/wav');
        return { name };
      }));
    }
    if (input.action === 'thumbnail' || input.action === 'select_thumbnail') {
      const action = input, token = randomUUID();
      const leaseKey = 'thumbnailLease';
      const update = (phase: 'start' | 'save' | 'release') => ref.firestore.runTransaction(async tx => {
        const current = (await tx.get(ref)).data();
        if (!current) throw new ApiError(404, 'Produksi tidak ditemukan.');
        if (phase === 'release') {
          if (current[leaseKey]?.id === token) tx.update(ref, { [leaseKey]: null });
          return;
        }
        if (current.thumbnailSubmitted) throw new ApiError(409, 'Video sudah masuk antrean pengiriman. Kelola thumbnail untuk video ini di YouTube Studio.');
        if (current.settings.kind !== 'video' || !['characters', 'character_review', 'producing', 'ready'].includes(current.state))
          throw new ApiError(409, 'Setujui naskah video panjang sebelum membuat thumbnail.');
        const thumbnails = current.thumbnails ?? { options: [null, null], selected: null };
        if (action.action === 'select_thumbnail') {
          if (!thumbnails.options.includes(action.id)) throw new ApiError(409, 'Usulan berubah. Muat ulang Studio.');
          tx.update(ref, { thumbnails: { ...thumbnails, selected: action.id }, revision: current.revision + 1 });
        } else if (thumbnails.options[action.slot] !== action.expected) {
          throw new ApiError(409, 'Usulan sudah berubah. Muat ulang Studio.');
        } else if (phase === 'start') {
          if ((current.thumbnailCount ?? 0) >= 6) throw new ApiError(429, 'Batas pembuatan thumbnail untuk produksi ini telah tercapai.');
          if (current[leaseKey]?.until > Date.now()) throw new ApiError(409, 'Thumbnail sedang dibuat. Tunggu sebentar, lalu muat ulang.');
          tx.update(ref, { [leaseKey]: { id: token, until: Date.now() + 180_000 } });
        } else {
          if (current[leaseKey]?.id !== token) throw new ApiError(409, 'Percobaan sudah diganti. Muat ulang Studio.');
          const options = [...thumbnails.options];
          options[action.slot] = token;
          tx.update(ref, { thumbnails: { ...thumbnails, options }, thumbnailCount: (current.thumbnailCount ?? 0) + 1, [leaseKey]: null, revision: current.revision + 1 });
        }
      });
      await update('start');
      if (action.action === 'thumbnail') {
        let phase = 'load_script';
        try {
          const opening = (await blockRef(ref, 0).get()).data();
          const sceneText = (opening?.scenes ?? []).map((scene: { narration: string }) => scene.narration).join(' ');
          const story = [job.outline?.description, sceneText].join(' ').slice(0, 4500);
          phase = 'load_previous_thumbnail';
          const original = action.expected ? await bytes(ref, 'thumb-' + action.expected + '.jpg') : undefined;
          phase = 'generate_thumbnail';
          const image = await withYouTubeUsage(ref, () => createYouTubeThumbnail(job.outline?.title ?? job.settings.topic, story, action.slot, action.note, job.models.imageModel, original, job.documentary3d));
          phase = 'save_thumbnail_file';
          await saveYouTubeThumbnail(object(ref, 'thumb-' + token + '.jpg'), image);
          phase = 'save_thumbnail_metadata';
          await update('save');
        } catch (error) {
          const detail = error && typeof error === 'object' ? error as { name?: unknown; code?: unknown; status?: unknown; requestID?: unknown } : {};
          console.error('youtube_thumbnail_revision_failed', {
            productionId: job.id, slot: action.slot, phase, model: job.models.imageModel,
            errorName: typeof detail.name === 'string' ? detail.name : 'unknown',
            code: typeof detail.code === 'string' ? detail.code : null,
            status: typeof detail.status === 'number' ? detail.status : null,
            requestId: typeof detail.requestID === 'string' ? detail.requestID : null,
          });
          throw error;
        } finally {
          await update('release').catch(error => {
            const detail = error && typeof error === 'object' ? error as { name?: unknown; code?: unknown } : {};
            console.error('youtube_thumbnail_lease_release_failed', {
              productionId: job.id,
              errorName: typeof detail.name === 'string' ? detail.name : 'unknown',
              code: typeof detail.code === 'string' ? detail.code : null,
            });
          });
        }
      }
      return noStoreJson({ production: await dto(ref, (await ref.get()).data() as Job) });
    }
    if (input.action === 'suggest_edit') {
      if (job.state !== 'script_review' || job.revision !== input.revision || !job.outline || input.index >= job.scriptIndex)
        throw new ApiError(409, 'Naskah sudah berubah. Buka kembali menit yang ingin direvisi.');
      const token = randomUUID();
      await ref.firestore.runTransaction(async tx => {
        const current = (await tx.get(ref)).data() as Job | undefined;
        if (!current || current.state !== 'script_review' || current.revision !== input.revision) throw new ApiError(409, 'Naskah sudah berubah. Buka kembali menit yang ingin direvisi.');
        if ((current.suggestEditCount ?? 0) >= 15) throw new ApiError(429, 'Batas saran revisi naskah untuk produksi ini telah tercapai.');
        if (current.suggestEditLease && current.suggestEditLease.until > Date.now()) throw new ApiError(409, 'Saran revisi sedang disusun. Tunggu sebentar.');
        tx.update(ref, { suggestEditLease: { id: token, until: Date.now() + 90_000 }, suggestEditCount: (current.suggestEditCount ?? 0) + 1 });
      });
      try {
        const proposal = await withYouTubeUsage(ref, () => (deps.suggest ?? suggestYouTubeScriptRevision)(job.settings, job.outline!, input.index, input.block.scenes, input.note, job.models.scriptModel));
        return noStoreJson({ proposal });
      } finally {
        await ref.firestore.runTransaction(async tx => {
          const current = (await tx.get(ref)).data() as Job | undefined;
          if (current?.suggestEditLease?.id === token) tx.update(ref, { suggestEditLease: null });
        }).catch(() => undefined);
      }
    }
    if ((input.action === 'approve_script' || input.action === 'approve_3d' || input.action === 'approve_documentary') && job.scriptSource === 'imported') {
      const saved = await ref.collection('blocks').orderBy('index').get();
      const issue = importPacingIssue(saved.docs.map(doc => doc.data() as YouTubeScriptBlock));
      if (issue) throw new ApiError(400, issue);
    }
    const savedCounts = input.action === 'edit' ? (await ref.collection('blocks').orderBy('index').get()).docs.map(doc => (doc.data() as YouTubeScriptBlock).scenes.length) : [];
    if (input.action === 'process') await runYouTubeProductionStep(ref, deps);
    else await ref.firestore.runTransaction(async tx => {
      const current = (await tx.get(ref)).data() as Job;
      const workspace = (await tx.get(context.actor.ref)).data();
      if (workspace?.ownerUid !== current.ownerUid) throw new ApiError(403, 'Pemilik workspace telah berubah.');
      if (input.action === 'stop') {
        if (current.state === 'ready') throw new ApiError(409, 'Video sudah selesai.');
        if (current.state !== 'cancelled') tx.update(ref, { state: 'cancelled', stoppedFrom: current.state, nextRunAt: idle, lease: null,
          retryAt: 0, attempts: 0, message: '', revision: current.revision + 1, updatedAt: Date.now() });
        return;
      }
      if (current.revision !== input.revision || current.lease && current.lease.until > Date.now()) throw new ApiError(409, 'Produksi sedang berubah. Muat status terbaru.');
      const patch: Partial<Job> = { revision: current.revision + 1, updatedAt: Date.now(), attempts: 0, message: '', retryAt: 0 };
      if (input.action === 'edit_film') {
        if (!current.filmStyle || !current.filmPlan || current.state !== 'script_review' || current.renderIndex || current.shortTracks)
          throw new ApiError(409, 'Adegan hanya dapat diubah sebelum produksi film otomatis.');
        tx.update(ref, { ...patch, ...storyboard(input.plan) });
        return;
      }
      if (input.action === 'save_shot_notes') {
        if (!current.shortFilm || !['ready', 'script_review'].includes(current.state) ||
            input.notes.length !== current.shortFilm.shots.length)
          throw new ApiError(409, 'Catatan tidak cocok dengan film yang sedang ditinjau.');
        tx.update(ref, { shortFilm: { ...current.shortFilm, notes: input.notes },
          revision: current.revision + 1, updatedAt: Date.now() });
        return;
      }
      if (input.action === 'approve_film') {
        if (!current.shortFilm || (!current.shortTracks && !(current.filmStyle && current.filmPlan)) || current.settings.kind !== 'short' || current.state !== 'script_review')
          throw new ApiError(409, 'Paket film pendek belum siap.');
        const connection = await tx.get(context.actor.ref.collection('private_youtube_connections').doc(context.businessId));
        if (connection.data()?.channelId !== dawnwrittenChannelId) throw new ApiError(409, 'Periksa kembali channel Dawnwritten.');
        const guard = context.actor.ref.collection('youtube_production_guards').doc(context.businessId);
        await checkProductionGuard(tx, guard, ref);
        tx.set(guard, { jobKey: ref.id });
        patch.state = 'producing'; patch.nextRunAt = Date.now();
      } else if (input.action === 'edit') {
        if (current.state !== 'script_review' || input.index >= current.settings.minutes) throw new ApiError(409, 'Naskah hanya dapat diedit sebelum produksi.');
        const block = { ...validateScriptBlock(input.block, current.scriptSource === 'imported',
          current.settings.story ? { index: input.index, total: current.settings.minutes } : undefined), index: input.index, chapter: current.outline!.chapters[input.index] };
        if (current.reusedMotion && block.scenes.length !== savedCounts[input.index]) throw new ApiError(400, 'Pertahankan jumlah adegan agar cocok dengan klip 3D.');
        validateCast(block, current.settings); tx.set(blockRef(ref, input.index), block);
        if (current.animationPack) patch.animationPack = null;
        patch.sceneCounts = savedCounts.map((count, index) => index === input.index ? block.scenes.length : count);
      } else if (input.action === 'revise_character') {
        const index = current.settings.characters.findIndex(actor => actor.id === input.characterId);
        if (current.state !== 'character_review' || index < 0 || current.imageIndex !== 0) throw new ApiError(409, 'Pemeran hanya dapat diubah pada tahap tinjauan acuan.');
        if ((current.characterVersions?.[input.characterId] ?? 1) >= 5) throw new ApiError(429, 'Batas revisi pemeran ini telah tercapai.');
        patch.settings = { ...current.settings, characters: current.settings.characters.map(actor => actor.id === input.characterId ? { ...actor, appearance: input.appearance, voice: input.voice, delivery: input.delivery } : actor) };
        patch.characterVersions = { ...current.characterVersions, [input.characterId]: (current.characterVersions?.[input.characterId] ?? 1) + 1 };
        patch.portraitIndex = index; patch.state = 'characters'; patch.nextRunAt = Date.now();
      } else if (input.action === 'approve_script' || input.action === 'approve_3d' || input.action === 'approve_documentary') {
        if (input.action === 'approve_3d') {
          if (current.settings.kind !== 'video' || current.settings.characters.length || !completeAnimation(current.animationPack, current.sceneCounts))
            throw new ApiError(409, 'Animasi 3D belum lengkap untuk naskah ini.');
          patch.animation3d = true;
          patch.imageIndex = current.animationPack.frames.length;
        }
        if (current.state !== 'script_review' || current.scriptIndex !== current.settings.minutes) throw new ApiError(409, 'Tinjau naskah lengkap sebelum produksi.');
        if (input.action === 'approve_documentary' && (current.settings.language !== 'en-US' || current.imageIndex || current.audioIndex || current.renderIndex || current.shortFilm || current.filmStyle || current.animationPack))
          throw new ApiError(409, 'Tinjau kembali sumber visual untuk produksi ini.');
        if (current.settings.language === 'en-US') {
          const connection = await tx.get(context.actor.ref.collection('private_youtube_connections').doc(context.businessId));
          if (input.action === 'approve_documentary') {
            if (!supportsDawnwrittenClips(current.settings, connection.data()?.channelId))
              throw new ApiError(409, 'Dokumenter 3D memerlukan video Dawnwritten berbahasa Inggris dengan narator saja.');
            patch.documentary3d = true;
            patch.documentaryVersion = 2;
            patch.cinematicDetails = true;
            patch.shotReview = { checked: 0, total: 0, changes: [], similar: [] };
            patch.animation3d = true;
            patch.narrativeComposition = true;
          }
          patch.burnInEnglishCaptions = connection.data()?.channelId === dawnwrittenChannelId;
          patch.cinematicClosing = current.settings.kind === 'video' && patch.burnInEnglishCaptions;
        }
        if (current.scriptSource === 'imported') {
          const guard = context.actor.ref.collection('youtube_production_guards').doc(context.businessId);
          await checkProductionGuard(tx, guard, ref);
          tx.set(guard, { jobKey: ref.id });
        }
        if (current.reusedMotion) patch.imageIndex = current.sceneCounts!.reduce((a, b) => a + b, 0);
        patch.openingFrames = youtubeOpeningFrames(current.settings);
        if (current.settings.kind === 'video') {
          patch.dawnwritten3d = !!(patch.animation3d && patch.cinematicClosing);
          patch.timedLongForm = !patch.dawnwritten3d;
        }
        patch.state = current.settings.characters.length ? 'characters' : 'producing'; patch.nextRunAt = Date.now();
      } else if (input.action === 'approve_characters') {
        if (current.state !== 'character_review' || current.portraitIndex !== current.settings.characters.length) throw new ApiError(409, 'Acuan karakter belum lengkap.');
        patch.state = 'producing'; patch.nextRunAt = Date.now();
      } else if (input.action === 'retry_now') {
        if (current.state !== 'producing' || current.attempts < 1) throw new ApiError(409, 'Produksi tidak sedang menunggu percobaan ulang.');
        patch.nextRunAt = Date.now(); patch.attempts = current.attempts;
      } else {
        if (current.state !== 'attention' && current.state !== 'cancelled') throw new ApiError(409, 'Produksi tidak menunggu pemulihan.');
        patch.state = resumeStage(current);
        if (patch.state !== 'script_review' || (!current.shortFilm && current.scriptSource !== 'imported')) {
          const guard = context.actor.ref.collection('youtube_production_guards').doc(context.businessId);
          await checkProductionGuard(tx, guard, ref);
          tx.set(guard, { jobKey: ref.id });
        }
        patch.nextRunAt = patch.state === 'script_review' || patch.state === 'character_review' ? idle : Date.now();
      }
      tx.update(ref, patch);
    });
    return noStoreJson({ production: await dto(ref, (await ref.get()).data() as Job) });
  } catch (error) { return errorResponse(error); }
}
function youtubeBlockSchemaForEdit() {
    return z.object({ scenes: z.array(z.object({ title: z.string(), supporting: z.string(), narration: z.string(),
    visual: z.string(), lines: z.array(z.object({ speakerId: z.string(), text: z.string() }).strict()), characterIds: z.array(z.string()) }).strict()).min(1) }).strict();
}

async function claim(ref: Ref) {
  const leaseId = randomUUID();
  const job = await ref.firestore.runTransaction(async tx => {
    const job = (await tx.get(ref)).data() as Job | undefined;
    if (!job || !['planning', 'scripting', 'characters', 'producing'].includes(job.state) || job.nextRunAt > Date.now() || job.lease && job.lease.until > Date.now()) return null;
    const workspace = ref.firestore.collection('workspaces').doc(job.workspaceId);
    const saved = (await tx.get(workspace)).data();
    if (!saved || saved.ownerUid !== job.ownerUid) { tx.update(ref, { state: 'attention', message: 'Pemilik workspace telah berubah.', nextRunAt: idle }); return null; }
    // Business existence is checked on every resumption, including scheduler invocations.
    await resolveBusinessContext(workspace, saved, job.businessId, tx);
    const until = Date.now() + 240_000;
    tx.update(ref, { lease: { id: leaseId, until }, nextRunAt: until });
    return job;
  });
  return job ? { job, leaseId } : null;
}
async function commit(ref: Ref, leaseId: string, patch: Partial<Job>, writes?: (tx: FirebaseFirestore.Transaction) => void) {
  await ref.firestore.runTransaction(async tx => {
    const current = (await tx.get(ref)).data() as Job;
    if (current.lease?.id !== leaseId || current.lease.until <= Date.now()) throw new Error('Produksi dilanjutkan proses lain.');
    const ws = (await tx.get(ref.firestore.collection('workspaces').doc(current.workspaceId))).data();
    if (ws?.ownerUid !== current.ownerUid) throw new Error('Pemilik workspace telah berubah.');
    writes?.(tx);
    tx.update(ref, { ...patch, lease: null, attempts: 0, message: '', retryAt: 0, nextRunAt: patch.nextRunAt ?? Date.now(), revision: current.revision + 1, updatedAt: Date.now() });
  });
}
export async function runYouTubeProductionStep(ref: Ref, deps: Dependencies = {}) {
  return withYouTubeUsage(ref, () => processYouTubeStep(ref, deps));
}
async function processYouTubeStep(ref: Ref, deps: Dependencies) {
  const claimed = await claim(ref); if (!claimed) return;
  const { job, leaseId } = claimed;
  let nextSpeakingRate: number | undefined;
  try {
    if (job.shortFilm) {
      if (job.settings.kind !== 'short' || job.state !== 'producing')
        throw new ApiError(409, 'Periksa paket film pendek sebelum melanjutkan.');
      let final: Buffer;
      let shortFilm = job.shortFilm;
      if (job.filmStyle && job.filmPlan) {
        const plan = filmPlanSchema.parse(job.filmPlan);
        const name = (index: number) => 'film-' + index + '.mp4';
        if (job.renderIndex < plan.shots.length) {
          const clip = await renderFilmShot(plan, job.filmStyle, job.renderIndex);
          await save(ref, name(job.renderIndex), clip, 'video/mp4');
          await commit(ref, leaseId, { renderIndex: job.renderIndex + 1 });
          return;
        }
        const result = await finishFilm(plan, job.filmStyle, i => bytes(ref, name(i)));
        final = result.final;
        shortFilm = { ...shortFilm, review: result.review };
        await save(ref, 'shots.jpg', result.sheet, 'image/jpeg');
      } else {
        if (!job.shortTracks) throw new ApiError(409, 'Paket film pendek belum siap.');
        const [picture, score] = await Promise.all([bytes(ref, 'picture.mp4', 96 * 1024 ** 2), bytes(ref, 'score.wav')]);
        final = await mixShort(picture, score, job.shortTracks, job.shortFilm.seconds);
      }
      const file = object(ref, 'final.mp4');
      // A retry or a stopped worker must never overwrite an already verified master.
      try {
        await file.save(final, { resumable: true, preconditionOpts: { ifGenerationMatch: 0 },
          metadata: { contentType: 'video/mp4', cacheControl: 'private, no-store', metadata: { pack: job.fingerprint } } });
      } catch (e) { if ((e as { code?: number }).code !== 412) throw e; }
      const [metadata] = await file.getMetadata();
      if (metadata.metadata?.pack !== job.fingerprint || !metadata.generation || Number(metadata.size) !== final.length)
        throw new ApiError(409, 'Hasil film tidak sesuai dengan paket yang ditinjau.');
      await commit(ref, leaseId, { state: 'ready', shortFilm, nextRunAt: idle, durationSeconds: job.shortFilm.seconds,
        videoBytes: final.length, sourceGeneration: String(metadata.generation), totalFrames: job.shortFilm.seconds * 24,
        renderIndex: job.shortFilm.shots.length });
      return;
    }
    // Older productions did not store a scene manifest. Derive it from their saved
    // scripts once; never infer positions from a fixed number of pictures per minute.
    if (!job.sceneCounts || job.sceneCounts.length !== job.scriptIndex) {
      const scripts = await ref.collection('blocks').orderBy('index').get();
      const counts = scripts.docs.map(doc => (doc.data() as YouTubeScriptBlock).scenes.length);
      if (counts.length !== job.scriptIndex) throw new Error('Naskah tersimpan belum lengkap.');
      await ref.firestore.runTransaction(async tx => {
        const current = (await tx.get(ref)).data() as Job;
        if (current.lease?.id !== leaseId) throw new Error('Produksi dilanjutkan proses lain.');
        tx.update(ref, { sceneCounts: counts });
      });
      job.sceneCounts = counts;
    }
    if (job.state === 'planning' || job.importQuotaPending) {
      const workspace = ref.firestore.collection('workspaces').doc(job.workspaceId);
      const ws = (await workspace.get()).data()!;
      await (deps.reserve ?? reserveGenerationAttempt)(workspace, workspace.id, effectiveWorkspacePlan(ws), workspace.collection('youtube_production_quotas').doc(job.id));
      if (job.importQuotaPending) { await commit(ref, leaseId, { importQuotaPending: false }); return; }
      if (job.filmStyle) {
        const plan = await (deps.filmPlan ?? planDawnwrittenFilm)(job.settings, job.filmStyle, job.models.scriptModel);
        await commit(ref, leaseId, { ...storyboard(filmPlanSchema.parse(plan)), scriptIndex: 1, state: 'script_review', nextRunAt: idle });
        return;
      }
      const outline = job.outline ?? await (deps.plan ?? planYouTubeVideo)(job.settings, job.brand, job.models.scriptModel);
      await commit(ref, leaseId, { outline, state: 'scripting' }); return;
    }
    if (job.state === 'scripting') {
      const previous = job.scriptIndex ? (await blockRef(ref, job.scriptIndex - 1).get()).data() as YouTubeScriptBlock : null;
      const source = job.sourceId ? (await sourcePartRef(ref, job.scriptIndex).get()).data() as SourcePart : undefined;
      const nextSource = job.sourceId && job.scriptIndex + 1 < job.settings.minutes
        ? (await sourcePartRef(ref, job.scriptIndex + 1).get()).data() as SourcePart : undefined;
      if (job.sourceId && (!source || (job.scriptIndex + 1 < job.settings.minutes && !nextSource)))
        throw new ApiError(409, 'Bahan bab tidak lengkap. Periksa film sumber.');
      const firstOpening = job.settings.story && job.scriptIndex && job.scriptIndex + 1 === job.settings.minutes
        ? (await blockRef(ref, 0).get()).data()?.scenes[0].narration : undefined;
      const block = await (deps.script ?? writeYouTubeBlock)(job.settings, job.brand, job.outline as YouTubeOutline, job.scriptIndex, previous, job.models.scriptModel,
        { source: source?.texts, nextSource: nextSource?.texts, motion: job.reusedMotion, firstOpening });
      if (source?.motion && block.scenes.length !== source.motion.length) throw new ApiError(409, 'Urutan klip sumber tidak cocok.');
      const complete = job.scriptIndex + 1 === job.settings.minutes;
      await commit(ref, leaseId, { scriptIndex: job.scriptIndex + 1, sceneCounts: [...job.sceneCounts, block.scenes.length], ...(complete ? { state: 'script_review', nextRunAt: idle } : {}) }, tx => tx.set(blockRef(ref, block.index), block)); return;
    }
    if (job.state === 'characters') {
      const actor = job.settings.characters[job.portraitIndex];
      const portraitName = characterMediaName(job, actor.id, 'jpg'), voiceName = characterMediaName(job, actor.id, 'wav');
      if (!(await object(ref, portraitName).exists())[0]) {
        const portrait = await createYouTubeCharacter(actor, job.models.imageModel);
        await save(ref, portraitName, portrait, 'image/jpeg');
      }
      if (!(await object(ref, voiceName).exists())[0]) {
        if ((await ref.get()).data()?.lease?.id !== leaseId) return;
        const sample = await generateCharacterVoiceSample(actor.name, actor.voice, actor.delivery, job.models.voiceModel, { language: job.settings.language });
        await save(ref, voiceName, sample, 'audio/wav');
      }
      const complete = job.portraitIndex + 1 === job.settings.characters.length;
      await commit(ref, leaseId, { portraitIndex: job.portraitIndex + 1, ...(complete ? { state: 'character_review', nextRunAt: idle } : {}) }); return;
    }
    const count = job.sceneCounts.reduce((sum, count) => sum + count, 0);
    if (job.animation3d && !job.documentary3d && (!completeAnimation(job.animationPack, job.sceneCounts) || job.imageIndex !== count))
      throw new ApiError(409, 'Klip animasi 3D belum lengkap.');
    // A continuous camera move may cross passage boundaries. Wait for all narration
    // timings before generating any visuals. Never fall back to paid stills on a retry.
    if (job.documentary3d && job.imageIndex < count && job.audioIndex >= job.settings.minutes) {
      const index = job.imageIndex;
      const { blockIndex, sceneIndex } = youtubeSceneLocation(job.sceneCounts, index);
      const first = index - sceneIndex;
      const block = (await blockRef(ref, blockIndex).get()).data() as YouTubeScriptBlock;
      const frames = job.sceneFrames?.slice(first, first + job.sceneCounts[blockIndex]);
      if (!frames || !job.animation3d) throw new Error('Waktu narasi dokumenter belum tersedia.');
      const part = job.documentaryPart ?? 0;
      const directed = job.documentaryVersion === 2;
      const limit = directed ? directedPartFrames : partFrames;
      const offset = part * limit;
      const length = Math.min(limit, frames[sceneIndex] - offset);
      let shots: DirectedShot[] | undefined;
      if (directed) {
        // Freeze the whole film once after recording. Every part and retry reads
        // the same decisions, even if a cut crosses chapter or lease boundaries.
        const path = 'documentary-v2/direction.json';
        let plan: DirectedShot[][];
        if (index === 0 && part === 0 && !job.shotReview?.checked) {
          const blocks = (await ref.collection('blocks').orderBy('index').get()).docs.map(d => d.data() as YouTubeScriptBlock);
          if (blocks.length !== job.sceneCounts.length || blocks.some((b,i)=>b.index !== i || b.scenes.length !== job.sceneCounts![i]) || job.sceneFrames?.length !== count)
            throw Error('Naskah dan waktu narasi belum lengkap.');
          plan = planDocumentary(blocks, job.sceneFrames, job.cinematicDetails);
          await save(ref, path, Buffer.from(JSON.stringify(plan)), 'application/json');
        } else {
          plan = JSON.parse((await bytes(ref, path)).toString());
        }
        // Only new approvals opt in. A review step never advances clip progress.
        if (job.shotReview && (!job.shotReview.total || job.shotReview.checked < job.shotReview.total)) {
          const { review, history } = await reviewShots(plan, job.shotReview, job.documentaryFingerprints ?? []);
          await commit(ref, leaseId, { shotReview: review, documentaryFingerprints: review.checked === review.total ? [] : history });
          return;
        }
        shots = reviewedPlan(plan, job.shotReview)[blockIndex];
        if (!shots?.length) throw Error('Rencana adegan tidak tersedia.');
      }
      const chunk = await renderDocumentaryClip(block, frames, sceneIndex, { offset, length }, shots);
      if ((await ref.get()).data()?.lease?.id !== leaseId) return;
      const partName = (i: number) => `documentary-v${job.documentaryVersion ?? 1}/parts/${index}-${i}.mp4`;
      if (offset + length < frames[sceneIndex]) {
        await save(ref, partName(part), chunk, 'video/mp4');
        await commit(ref, leaseId, { documentaryPart: part + 1 });
        return;
      }
      const names = Array.from({ length: part }, (_, i) => partName(i));
      const clip = part ? await joinDocumentaryParts([...await Promise.all(names.map(name => bytes(ref, name))), chunk]) : chunk;
      await save(ref, documentaryName(index, job.documentaryVersion), clip, 'video/mp4');
      await commit(ref, leaseId, { imageIndex: index + 1, documentaryPart: 0 });
      if (part)
        await Promise.allSettled(names.map(name => object(ref, name).delete({ ignoreNotFound: true })));
      return;
    }
    if (!job.documentary3d && job.imageIndex < count && (!job.timedLongForm || job.audioIndex >= job.settings.minutes)) {
      const cached = await Promise.all(['photo.jpg', 'overlay.png', 'preview.jpg'].map(suffix => object(ref, `${job.imageIndex}-${suffix}`).exists()));
      if (cached.every(([exists]) => exists)) { await commit(ref, leaseId, { imageIndex: job.imageIndex + 1 }); return; }
      const location = youtubeSceneLocation(job.sceneCounts, job.imageIndex);
      const block = (await blockRef(ref, location.blockIndex).get()).data() as YouTubeScriptBlock;
      const scene = block.scenes[location.sceneIndex];
      const portraits = await Promise.all(scene.characterIds.map(async id => ({ id, bytes: await bytes(ref, characterMediaName(job, id, 'jpg')) })));
      const previousLocation = job.imageIndex ? youtubeSceneLocation(job.sceneCounts, job.imageIndex - 1) : null;
      const previousBlock = previousLocation && previousLocation.blockIndex !== location.blockIndex ? (await blockRef(ref, previousLocation.blockIndex).get()).data() as YouTubeScriptBlock : block;
      const priorScene = previousLocation ? previousBlock.scenes[previousLocation.sceneIndex] : undefined;
      const previous = priorScene ? { visual: priorScene.visual, narration: priorScene.narration } : undefined;
      const candidateName = `${job.imageIndex}-candidate.jpg`;
      const hasCandidate = (await object(ref, candidateName).exists())[0];
      const rejectedCandidate = job.lastFailure?.code === 'photo_layout' && job.lastFailure.unit === job.imageIndex && job.lastFailure.layoutVersion === YOUTUBE_LAYOUT_VERSION;
      const photo = hasCandidate && !rejectedCandidate ? await bytes(ref, candidateName)
        : await createYouTubePhoto(scene, job.settings, job.brand, job.models.imageModel, portraits, previous, rejectedCandidate, job.narrativeComposition, job.imageIndex, youtubeShotContext(job.outline, block, location.sceneIndex));
      // A stop during the provider call invalidates this lease before its result enters the gallery.
      if ((await ref.get()).data()?.lease?.id !== leaseId) return;
      // Save the generated candidate before layout checks, so diagnostics and repair
      // can reuse it instead of paying for another image after an interrupted write.
      if (!hasCandidate || rejectedCandidate) await save(ref, candidateName, photo, 'image/jpeg');
      const frame = await composeYouTubeFrame(photo, scene, job.settings, job.brand, job.imageIndex, job.narrativeComposition);
      await Promise.all([save(ref, `${job.imageIndex}-photo.jpg`, frame.photo, 'image/jpeg'), save(ref, `${job.imageIndex}-overlay.png`, frame.overlay, 'image/png'), save(ref, `${job.imageIndex}-preview.jpg`, frame.image, 'image/jpeg')]);
      await commit(ref, leaseId, { imageIndex: job.imageIndex + 1 }); return;
    }
    if (job.audioIndex < job.settings.minutes) {
      const block = (await blockRef(ref, job.audioIndex).get()).data() as YouTubeScriptBlock;
      const targetFrames = job.timedLongForm ? longFormBlockFrames(job.settings.minutes, job.audioIndex, job.openingFrames ?? 0, job.cinematicClosing ? YOUTUBE_CLOSING_FRAMES : 0) : undefined;
      const timingDirection = job.settings.story
        ? ' Speak at a natural, lively conversational pace. Aim for 82 seconds for the full episode, with short pauses.' +
          (job.lastFailure?.code === 'story_fast' ? ' Leave more room between thoughts.' : job.lastFailure?.code === 'story_slow' ? ' Keep the phrases flowing.' : '')
        : targetFrames ? ` Aim for ${Math.round(targetFrames / 25)} seconds for this entire passage. Use a measured documentary cadence.` : '';
      const scenes = block.scenes.map(scene => ({ lines: scene.lines.map(line => {
        const character = job.settings.characters.find(actor => actor.id === line.speakerId);
        return { text: line.text, voice: character?.voice ?? job.settings.voice, delivery: (character ? `${character.name}. ${character.delivery}` : youtubeNarratorDelivery(job.settings)) + timingDirection };
      }) }));
      // A retry of deterministic TTS must change the rate if the previous take missed the chapter length.
      const timedShort = job.settings.kind === 'short' && !job.settings.story;
      const previousRateError = timedShort && job.attempts > 0 ? job.lastFailure?.code : undefined;
      const suggestedRate = job.lastFailure?.unit === job.audioIndex ? job.lastFailure.nextSpeakingRate : undefined;
      let achirdSpeakingRate = job.timedLongForm ? (job.attempts ? suggestedRate : undefined) ?? job.narratorRate ?? 1 : 1;
      if (job.settings.story) achirdSpeakingRate = suggestedRate ?? 1;
      if (previousRateError === 'achird_too_short') achirdSpeakingRate = suggestedRate ?? (job.attempts > 1 ? .72 : .82);
      if (previousRateError === 'achird_too_long') achirdSpeakingRate = suggestedRate ?? (job.attempts > 1 ? 1.3 : 1.16);
      const voiceOptions = { story: job.settings.story, language: job.settings.language, model: job.models.voiceModel, timeoutMs: 150_000, achirdSpeakingRate };
      const delivery = youtubeNarratorDelivery(job.settings) + timingDirection + (timedShort && job.attempts && job.lastFailure?.code === 'youtube_narration_pacing'
        ? ' Baca bagian ini dalam sekitar 54 detik. Jaga aliran kata di dalam frasa. Jeda antargambar disiapkan saat penyuntingan.' : '');
      const hasCharacterDialogue = block.scenes.some(scene => scene.lines.some(line => line.speakerId !== 'narrator'));
      // Older narrator-only jobs already have a usable reference in their opening scene.
      const referenceScene = job.narratorReferenceScene ?? (job.audioIndex > 0 && !job.settings.characters.length ? 0 : undefined);
      const voice = job.dawnwritten3d && !hasCharacterDialogue && job.settings.voice === 'achird'
        ? await dawnwrittenNarration(block.scenes.map(scene => scene.narration),
          job.audioIndex + 1 === job.settings.minutes || block.chapter !== job.outline?.chapters[job.audioIndex + 1])
        : hasCharacterDialogue || job.settings.voice === 'achird'
        ? await generateDialogueVoiceover(scenes, { ...voiceOptions, continuousNarrator: !hasCharacterDialogue })
        : await generateYouTubeNarration(block.scenes.map(scene => scene.narration), {
          ...voiceOptions, voice: job.settings.voice, delivery,
          referencePcm: referenceScene === undefined ? undefined : await bytes(ref, `${referenceScene}.pcm`),
        });
      const usesAchird = scenes.some(scene => scene.lines.some(line => line.voice === 'achird'));
      const rawSeconds = voice.pcm.length / 48000;
      if (!voice.sceneDurations || voice.sceneDurations.length !== block.scenes.length || (timedShort && !usesAchird && (rawSeconds < 44 || rawSeconds > 79))) throw new Error('Suara belum sesuai durasi naskah.');
      const paced = 'continuousNarration' in voice && voice.continuousNarration
        ? { pcm: voice.pcm, sceneDurations: voice.sceneDurations }
        : paceYouTubeSpeech(voice.pcm, voice.sceneDurations, block.scenes.map(scene => scene.narration));
      if (targetFrames !== undefined) {
        const seconds = paced.pcm.length / 48000;
        const ratio = seconds / (targetFrames / 25);
        if (ratio < .90 || ratio > 1.10) {
          if (usesAchird) nextSpeakingRate = Math.max(.5, Math.min(1.5, Math.round(100 * achirdSpeakingRate * ratio) / 100));
          throw new ApiError(503, 'Tempo narasi belum sesuai target durasi. Rekaman bagian ini perlu disesuaikan.', 'long_form_narration_pacing');
        }
      }
      const seconds = paced.pcm.length / 48000;
      const episodeTarget = Math.max(75, Math.min(89.8, seconds)); // AAC priming headroom
      if (job.settings.story && Math.abs(seconds / episodeTarget - 1) > .08) {
        if (usesAchird) nextSpeakingRate = Math.max(.9, Math.min(1.1, retakeAchirdRate(achirdSpeakingRate, seconds, 82)));
        throw new ApiError(503, 'Rekam ulang narasi dengan tempo alami untuk 75–90 detik.', seconds < 75 ? 'story_fast' : 'story_slow');
      }
      const frames = sceneFrameCounts(paced.sceneDurations, job.settings.story ? episodeTarget : targetFrames !== undefined ? targetFrames / 25 : timedShort ? 59.8 : undefined);
      // Retake upstream while the recording is still replaceable. Never save a timeline
      // that requires rushing the narration or that the renderer cannot normalize.
      if (timedShort && paced.sceneDurations.some((seconds, i) => seconds * 25 / frames[i] > (hasCharacterDialogue ? 1.35 : 1.2) || seconds * 25 / frames[i] < .72)) {
        if (usesAchird) nextSpeakingRate = retakeAchirdRate(achirdSpeakingRate, paced.pcm.length / 48000, 59.8);
        const reason = usesAchird ? (paced.pcm.length / 48000 < 59.8 ? 'achird_too_short' : 'achird_too_long') : 'youtube_narration_pacing';
        throw new ApiError(503, 'Narasi perlu direkam kembali agar nyaman diikuti.', reason);
      }
      const mastered = await masterYouTubeNarration(paced.pcm);
      let offset = 0;
      const firstScene = job.sceneCounts.slice(0, job.audioIndex).reduce((sum, count) => sum + count, 0);
      for (let i = 0; i < block.scenes.length; i++) {
        const size = Math.round(paced.sceneDurations[i] * 24000) * 2;
        await save(ref, `${firstScene + i}.pcm`, mastered.subarray(offset, offset + size), 'application/octet-stream'); offset += size;
      }
      if (offset !== paced.pcm.length) throw new Error('Batas dialog belum sesuai audio tersimpan.');
      const narratorScene = block.scenes.findIndex(scene => scene.lines.every(line => line.speakerId === 'narrator'));
      await commit(ref, leaseId, { ...(referenceScene === undefined && narratorScene >= 0 ? { narratorReferenceScene: firstScene + narratorScene } : {}), ...(job.timedLongForm && usesAchird ? { narratorRate: achirdSpeakingRate } : {}), audioIndex: job.audioIndex + 1, sceneFrames: [...(job.sceneFrames ?? []).slice(0, firstScene), ...frames] }, tx => frames.forEach((frameCount, i) => tx.set(sceneRef(ref, firstScene + i), { frames: frameCount, ...(job.narrativeComposition ? { caption: block.scenes[i].narration } : {}) }))); return;
    }
    const animationSource = (index: number) => job.documentary3d
        ? bytes(ref, documentaryName(index, job.documentaryVersion)).then(animation => ({ animation, sourceFrames: job.sceneFrames![index] }))
        : bytes(ref, animationName(job.animationPack!, index)).then(animation => ({ animation, sourceFrames: job.animationPack!.frames[index] }));
    if (job.renderIndex < count) {
      const index = job.renderIndex;
      const { blockIndex, sceneIndex } = youtubeSceneLocation(job.sceneCounts, index);
      const part = job.settings.story ? { number: blockIndex + 1, total: job.settings.minutes,
        lastScene: sceneIndex + 1 === job.sceneCounts[blockIndex], english: job.settings.language === 'en-US' } : undefined;
      const reuse = async () => {
        const shot = ((await sourcePartRef(ref, blockIndex).get()).data() as SourcePart).motion![sceneIndex];
        const parent = ref.firestore.collection(collection).doc(key(job, job.ownerUid, job.sourceId!));
        return { animation: await bytes(parent, shot.name), sourceFrames: shot.frames };
      };
      const source = job.reusedMotion ? reuse() : job.documentary3d || job.animation3d
        ? animationSource(index)
        : Promise.all([bytes(ref, `${index}-photo.jpg`), bytes(ref, `${index}-overlay.png`)]).then(([photo, overlay]) => ({ photo, overlay }));
      const [visual, pcm, previousFrame, scene] = await Promise.all([source, bytes(ref, `${index}.pcm`), index && (!part || sceneIndex > 0) && !job.documentary3d ? bytes(ref, `${index - 1}-last.jpg`) : undefined, sceneRef(ref, index).get()]);
      const frames = Number(scene.data()?.frames);
      const result = await renderYouTubeScene({ ...visual, pcm, previousFrame, frames, part, caption: !part && job.settings.language === 'en-US' && !job.burnInEnglishCaptions ? undefined : scene.data()?.caption,
        startFrame: part ? job.sceneFrames!.slice(index - sceneIndex, index).reduce((a,b) => a+b, 0) : (job.openingFrames ?? 0) + job.totalFrames, followsOpening: index === 0 && !!job.openingFrames, index, kind: job.settings.kind });
      await Promise.all([save(ref, `${index}.ts`, result.ts, 'video/mp2t'), save(ref, `${index}-render.pcm`, result.audio, 'application/octet-stream'), save(ref, `${index}-last.jpg`, result.last, 'image/jpeg')]);
      await commit(ref, leaseId, { renderIndex: index + 1, totalFrames: job.totalFrames + frames }, tx => {
        if (job.documentary3d && result.cues?.length) tx.update(sceneRef(ref,index), { speechCues: result.cues });
      }); return;
    }
    // One independently playable file per episode. Resume at the first uncommitted MP4.
    if (job.settings.story && job.settings.minutes > 1) {
      const part = job.episodeSeconds?.length ?? 0;
      const start = job.sceneCounts.slice(0, part).reduce((a, b) => a + b, 0);
      const end = start + job.sceneCounts[part];
      const frames = job.sceneFrames!.slice(start, end).reduce((a, b) => a + b, 0);
      if (frames < 75 * 25 || frames > 90 * 25) throw new ApiError(409, 'Periksa durasi Part ' + (part + 1));
      const chunks = (suffix: string) => Readable.from((async function* () {
        for (let i = start; i < end; i++) for await (const chunk of object(ref, i + suffix).createReadStream()) yield chunk;
      })());
      const file = object(ref, 'part-' + (part + 1) + '.mp4');
      await remuxYouTubeVideo(chunks('.ts'), chunks('-render.pcm'), file.createWriteStream({
        resumable: true, metadata: { contentType: 'video/mp4', cacheControl: 'private, no-store' },
      }), frames);
      const [metadata] = await file.getMetadata();
      if (!(Number(metadata.size) > 0)) throw new Error('File Part belum lengkap.');
      const episodeSeconds = [...(job.episodeSeconds ?? []), frames / 25];
      const done = episodeSeconds.length === job.settings.minutes;
      await commit(ref, leaseId, { episodeSeconds, ...(done ? { state: 'ready', nextRunAt: idle, durationSeconds: job.totalFrames / 25 } : {}) });
      if (done) await cleanupIntermediateSceneFiles(ref, count).catch(() => undefined);
      return;
    }
    // Jobs approved before the title card was introduced have no intro or timestamp offset.
    const cinema = job.dawnwritten3d && job.openingFrames === 150
      ? await dawnwrittenOpening((await blockRef(ref, 0).get()).data()?.scenes?.[0]?.narration ?? '', () => animationSource(0))
      : undefined;
    const opening = cinema ?? (job.openingFrames ? await renderYouTubeOpening(job.settings.language ?? 'id-ID', job.openingFrames) : undefined);
    const narratedFrames = (job.openingFrames ?? 0) + job.totalFrames;
    const closing = job.cinematicClosing ? await renderYouTubeClosing(await bytes(ref, `${count - 1}-last.jpg`), narratedFrames) : undefined;
    const finalFrames = narratedFrames + (closing?.frames ?? 0);
    if (job.timedLongForm && finalFrames !== job.settings.minutes * 60 * 25) throw new ApiError(409, 'Durasi hasil berbeda dari target naskah. Periksa waktu adegan sebelum menyelesaikan video.', 'long_form_duration_mismatch');
    // Stream the encoded segments in order with backpressure. No giant Buffer or browser upload.
    const source = Readable.from((async function* () {
      if (opening) yield opening.ts;
      for (let index = 0; index < count; index++) for await (const chunk of object(ref, `${index}.ts`).createReadStream()) yield chunk;
      if (closing) yield closing.ts;
    })());
    const effects = job.documentaryVersion === 2 && job.cinematicDetails
      ? documentaryFoley(reviewedPlan(JSON.parse((await bytes(ref, 'documentary-v2/direction.json')).toString()), job.shotReview))
      : undefined;
    const audio = Readable.from((async function* () {
      if (opening) yield opening.audio;
      let tail = cinema?.tail;
      const score = job.documentary3d
        ? documentaryScore(job.outline?.chapters ?? [], job.sceneCounts!, job.sceneFrames!, closing?.frames ?? 0, (tail?.length ?? 0) / 2)
        : undefined;
      for (let index = 0; index < count; index++) {
        const file = object(ref, `${index}-render.pcm`);
        // Resume media created before continuous audio was introduced, without
        // generating another voice or redoing already approved pictures.
        if (!(await file.exists())[0]) {
          const scene = (await sceneRef(ref, index).get()).data();
          await save(ref, `${index}-render.pcm`, await normalizeYouTubeSceneAudio(await bytes(ref, `${index}.pcm`), Number(scene?.frames)), 'application/octet-stream');
        }
        if (tail?.length || score) {
          const pcm = await bytes(ref, `${index}-render.pcm`);
          const mixed = tail?.length ? mixScore(pcm, tail) : pcm;
          const bed = score ? score(mixed) : mixed;
          yield effects ? effects(bed) : bed;
          tail = tail?.subarray(pcm.length);
        } else {
          for await (const chunk of file.createReadStream()) yield chunk;
        }
      }
      if (closing) yield score ? score(closing.audio) : closing.audio;
    })());
    const final = object(ref, 'final.mp4');
    await remuxYouTubeVideo(source, audio, final.createWriteStream({ resumable: true, metadata: { contentType: 'video/mp4', cacheControl: 'private, no-store' } }), finalFrames);
    const [metadata] = await final.getMetadata();
    const size = Number(metadata.size);
    if (!Number.isSafeInteger(size) || size <= 0 || size > 4 * 1024 ** 3) throw new Error('Video akhir perlu diperiksa.');
    await commit(ref, leaseId, { state: 'ready', nextRunAt: idle, durationSeconds: finalFrames / 25, videoBytes: size, sourceGeneration: String(metadata.generation) });
    await cleanupIntermediateSceneFiles(ref, count).catch(() => undefined);
  } catch (error) {
    const phase = job.filmPlan && job.renderIndex < job.filmPlan.shots.length ? 'render' : job.shortFilm ? 'merge' : job.state === 'planning' ? 'outline' : job.state === 'scripting' ? 'script' : job.state === 'characters' ? 'characters'
      : (job.timedLongForm || job.documentary3d) && job.audioIndex < job.settings.minutes ? 'audio' : job.imageIndex < (job.sceneCounts ?? []).reduce((a, b) => a + b, 0) ? 'images' : job.audioIndex < job.settings.minutes ? 'audio' : job.renderIndex < (job.sceneCounts ?? []).reduce((a, b) => a + b, 0) ? 'render' : 'merge';
    const raw = error as { code?: unknown; status?: unknown; name?: unknown; message?: unknown };
    const code = raw.message === 'Foto perlu ruang teks yang lebih tenang. Adegan ini akan diperbaiki.' ? 'photo_layout'
      : typeof raw.code === 'string' && /^[a-z0-9_.-]{1,80}$/i.test(raw.code) ? raw.code
      : typeof raw.name === 'string' && /^[a-z0-9_]{1,80}$/i.test(raw.name) ? raw.name : 'production_step_error';
    const lastFailure = { phase, code, status: typeof raw.status === 'number' ? raw.status : null, at: Date.now(),
      ...(nextSpeakingRate === undefined ? {} : { unit: job.audioIndex, nextSpeakingRate }),
      ...(phase === 'images' ? { unit: job.imageIndex } : {}), ...(code === 'photo_layout' ? { layoutVersion: YOUTUBE_LAYOUT_VERSION } : {}) };
    console.error('youtube_production_step_retry', { productionId: job.id, ...lastFailure });
    await ref.firestore.runTransaction(async tx => {
      const current = (await tx.get(ref)).data() as Job;
      if (current.lease?.id !== leaseId) return;
      const attempts = current.attempts + 1;
      const attention = attempts >= 8 || error instanceof ApiError && [400, 401, 403, 409].includes(error.status);
      const retryAt = Date.now() + Math.min(300_000, 15_000 * 2 ** Math.min(attempts, 5));
      const attentionMessage = code === 'photo_layout'
        ? `Teks pada gambar adegan ${job.imageIndex + 1} belum terbaca selama kamera bergerak. Lanjutkan produksi yang sama untuk memperbaiki adegan ini.`
        : error instanceof ApiError ? error.message : 'Satu bagian belum selesai setelah beberapa percobaan. Bagian yang berhasil tetap tersimpan; lanjutkan produksi yang sama.';
      tx.update(ref, { lease: null, attempts, lastFailure, revision: current.revision + 1, updatedAt: Date.now(),
        ...(attention ? { state: 'attention', nextRunAt: idle, message: attentionMessage } : { nextRunAt: retryAt, retryAt, message: 'Sedang memperbaiki bagian yang belum selesai. Hasil sebelumnya tetap tersimpan.' }) });
    });
  }
}
export async function tickYouTubeProductions() {
  const docs = await adminDb().collection(collection).where('nextRunAt', '<=', Date.now()).orderBy('nextRunAt').limit(1).get();
  for (const doc of docs.docs) await runYouTubeProductionStep(doc.ref);
  return { inspected: docs.size };
}
async function cleanupIntermediateSceneFiles(ref: Ref, sceneCount: number) {
  const suffixes = ['-candidate.jpg', '-photo.jpg', '-overlay.png', '-last.jpg', '.pcm', '-render.pcm', '.ts'];
  const names: string[] = [];
  for (let index = 0; index < sceneCount; index++) {
    for (const suffix of suffixes) names.push(`${index}${suffix}`);
  }
  for (let offset = 0; offset < names.length; offset += 20) {
    await Promise.allSettled(names.slice(offset, offset + 20).map(name => {
      const file = object(ref, name) as { delete?: (opts?: { ignoreNotFound?: boolean }) => Promise<unknown> };
      return typeof file.delete === 'function' ? file.delete({ ignoreNotFound: true }) : Promise.resolve();
    }));
  }
}
export const productionMediaAccess = { owned, object, collection, characterMediaName };
