import { randomUUID } from 'node:crypto';
import { assetBusiness, assertBusinessTargets } from '../business-context';
import { resolveBusinessContext } from './business-contexts';
import { buildVisualBusinessContext } from '../content-business-context';
import { animatedReelsStyles, reelsMusicOptions, resolveReelsMusic } from '../reels-style';
import { directReelsScene, planReelsObjects } from './reels-style';
import { profileFingerprint } from '../profile-fingerprint';
import { composeCarouselPhoto, prepareCarouselLayout } from './carousel-layout';
import { carouselPlanSchema, validateCarouselPlan } from '../carousel-plan';
import { resolveContentSource } from '../content-source';
import sharp from 'sharp';
import { z } from 'zod';
import { adminBucket } from './firebase';
import { requireUser, requireWorkspace } from './auth';
import { ApiError, readJson } from './http';
import { GenerationStageError } from './content-generation-stream';
import { savedBrandPalette } from '../brand-visual-dna';
import { MAX_CONTENT_REFERENCES } from '../content-reference-options';
import { resolveReferenceRoles } from '../content-reference-roles';
import { forbiddenContentMatches } from '../content-policy';
import { REELS_ARTWORK, composeReelsOriginalOverlay, composeReelsScene, composeSocialVisual, finishEditorialCarousel, preflightSocialVisualText, prepareReelsCopyBatch, reelsPhotoSweepBounds, reelsUnderlineArea, shortVisualCta, visualWebsite } from './content-compositor';
import { loadContentReferences } from './content-references';
import { isWorkspacePhoto, listWorkspacePhotos, normalizeWorkspacePhoto, persistWorkspacePhoto } from './brand-assets';
import type { GenerationProgress, GenerationStage, VideoMotionQuota } from '../content-generation';
import { effectiveWorkspacePlan } from '../subscription';
import { generateContentWithSavedAgent } from './content-agent';
import { generateSocialPostImage, scheduledArtworkCopy, type SocialPostImageParams } from './content-image';
import { verifyScheduledArtwork, scheduledArtworkRepairFeedback, SCHEDULED_ARTWORK_REVIEW_BUDGET_MS } from './scheduled-artwork-review';
import { verifyScheduledScript } from './scheduled-script-review';
import { applySelectedAccountBrand } from '../account-brand-name';
import { estimateStudioCost, reelsMotionClipCount } from '../content-cost';
import { youtubeVoiceSchema, type YouTubeProductionSettings } from '../youtube-production';
import { generateReelsHeroMotion } from './reels-motion';
import { generateReelsVoiceover, REELS_VOICE_DISCLOSURE, resolveWorkspaceYouTubeVoice } from './reels-voice';
import { resolveAdminModels } from './admin-settings';
import { DEFAULT_CONTENT_MODELS } from '../admin-settings';
import { renderReelsVideo } from './reels-renderer';
import { scheduledReelsCheckpoint } from './scheduled-reels-checkpoint';
import { scheduledGenerationCheckpoint } from './scheduled-generation-checkpoint';
import { buildRenderedVisualSvg } from '../veloxa-visual-renderer';
import { publicConnection } from './meta-oauth';
import { readSocialAccounts, connectionIdSchema } from './social-accounts';
import { selectDraftAccounts, toAccountTarget } from './social-targets';
import { MAX_PUBLISH_ACCOUNTS } from '../social-account-identity';
import { getMetaLoginProvider, type MetaConnection as StoredMetaConnection } from './meta-graph';
import { assertVideoMotionQuotaAvailable, consumeVideoMotionQuota, generationQuotaStatus, reserveGenerationAttempt, videoMotionQuotaStatus } from './generation-policy';
import { readPublicationQuota } from './publication-quota';
import type { MetaConnection } from './meta-graph';
import {parseAssetKind} from '../asset-kind';
import type { BrandProfile, ContentDraft } from '../veloxa-types';

export async function savePublicJpeg(workspaceId: string, section: 'renders' | 'vault', bytes: Buffer, bucket = adminBucket(), mimeType: 'image/jpeg' | 'video/mp4' = 'image/jpeg') {
  const path = `workspaces/${workspaceId}/${section}/${randomUUID()}.${mimeType === 'video/mp4' ? 'mp4' : 'jpg'}`;
  const token = randomUUID();
  await bucket.file(path).save(bytes, { resumable: false, metadata: { contentType: mimeType, cacheControl: 'private, max-age=3600', metadata: { firebaseStorageDownloadTokens: token } } });
  return { storagePath: path, url: `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket.name)}/o/${encodeURIComponent(path)}?alt=media&token=${token}` };
}

async function savePublicMp4(workspaceId: string, bytes: Buffer, bucket = adminBucket()) {
  return savePublicJpeg(workspaceId, 'renders', bytes, bucket, 'video/mp4');
}

export async function uploadBrandPhoto(request: Request) {
  await requireUser(request);
  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size < 1 || size > 9 * 1024 * 1024) throw new ApiError(413, 'Ukuran unggahan tidak valid atau melebihi 8 MB.');
  const body = await request.formData();
  const { ref, workspaceId, user, workspace } = await requireWorkspace(request, body.get('workspaceId'));
  const {context}=await resolveBusinessContext(ref,workspace,body.get('businessId'));
  const file = body.get('file');
  if (!(file instanceof File) || file.size < 1 || file.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new ApiError(400, 'Pilih gambar JPEG, PNG, atau WebP maksimal 8 MB.');
  const { bytes, mime } = await normalizeWorkspacePhoto(file);
  let kind;try{if(body.get('category'))kind=parseAssetKind({category:body.get('category'),customCategoryLabel:body.get('customCategoryLabel')||''});}catch(error){throw new ApiError(400,error instanceof Error?error.message:'Jenis aset tidak valid.');}
  const requestedTitle = z.string().trim().max(160).parse(body.get('title') || '');
  return persistWorkspacePhoto(ref, workspaceId, user.uid, bytes, requestedTitle || file.name.replace(/\.[^.]+$/, '').slice(0, 160),undefined,context.id,kind,mime);
}

export const contentInput = z.object({ operationId:z.string().uuid().optional(), sourceMode:z.enum(['manual','offerings']).optional(),offeringIds:z.array(z.string().min(1).max(180)).max(30).optional(),contentIntent:z.enum(['auto','education','introduction','promotion']).optional(), workspaceId: z.string(), businessId:z.string().optional(), selectedConnectionIds: z.array(connectionIdSchema).max(MAX_PUBLISH_ACCOUNTS).refine(ids => new Set(ids).size === ids.length).optional(), topic: z.string().trim().max(1000).default(''), expectedProfileFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(), format: z.enum(['single_post', 'carousel', 'short_video']).default('single_post'), reelsMusic: z.enum(reelsMusicOptions).optional(), reelsStyle: z.enum(animatedReelsStyles).optional(), reelsMotionMode: z.enum(['standard', 'hero_ai', 'full_ai']).optional(), reelsVoice: z.union([z.literal('auto'), youtubeVoiceSchema]).optional(), sourceAssetId: z.string().uuid().optional(), referenceAssetIds: z.array(z.string().uuid()).max(MAX_CONTENT_REFERENCES).refine(ids => new Set(ids).size === ids.length).optional(), referenceInstruction: z.string().trim().max(1000).optional(), referenceRoles:z.record(z.string().uuid(),z.enum(['visual','logo','screenshot'])).optional(), carouselPlan: carouselPlanSchema.optional() });

function fitReelsCaption(draft: ContentDraft, overflow: string[]) {
  const maxLength = 2_200;
  const join = (...parts: string[]) => parts.filter(Boolean).join('\n\n');
  const length = (value: string) => [...value].length;
  const original = join(draft.caption, ...overflow.filter(line => !draft.caption.includes(line)));
  if (length(join(original, REELS_VOICE_DISCLOSURE, draft.hashtags.join(' '))) <= maxLength) {
    draft.caption = original;
    return;
  }
  const reserved: string[] = [];
  for (const line of overflow) {
    if (length(join(...reserved, line, REELS_VOICE_DISCLOSURE)) <= maxLength) reserved.push(line);
  }
  const build = (body: string) => join(body, ...reserved.filter(line => !body.includes(line)));
  let body = draft.caption;
  if (length(join(build(body), REELS_VOICE_DISCLOSURE)) > maxLength) {
    body = '';
    for (const { segment } of new Intl.Segmenter('id', { granularity: 'sentence' }).segment(draft.caption)) {
      const next = (body + segment).trimEnd();
      if (length(join(build(next), REELS_VOICE_DISCLOSURE)) > maxLength) break;
      body += segment;
    }
    body = body.trim() || (length(join(build(draft.title), REELS_VOICE_DISCLOSURE)) <= maxLength ? draft.title : '');
  }
  draft.caption = build(body);
  const hashtags: string[] = [];
  for (const hashtag of draft.hashtags) {
    if (length(join(draft.caption, REELS_VOICE_DISCLOSURE, [...hashtags, hashtag].join(' '))) <= maxLength) hashtags.push(hashtag);
  }
  draft.hashtags = hashtags;
}

export async function createSocialContent(request: Request, dependencies: {
  authorize?: typeof requireWorkspace;
  storage?: ReturnType<typeof adminBucket>;
  generate?: typeof generateContentWithSavedAgent;
  renderImage?: typeof generateSocialPostImage;
  verifyArtwork?: typeof verifyScheduledArtwork;
  verifyScript?: typeof verifyScheduledScript;
  scheduledExplicitTopic?: string;
  scheduledRepairBudget?: () => number;
  recoverScheduledReelsArtwork?: 'photo' | 'simplified';
  scheduledDraft?: {
    id: string;
    quotaJob?: FirebaseFirestore.DocumentReference;
    scheduledAt?: number;
    assertActive?: () => Promise<unknown>;
    updateJob?: (values: Record<string, unknown>) => Promise<void>;
    persist: (ref: FirebaseFirestore.DocumentReference, record: FirebaseFirestore.DocumentData) => Promise<void>;
  };
  generateVoice?: typeof generateReelsVoiceover;
  generateHeroMotion?: typeof generateReelsHeroMotion;
  renderVideo?: typeof renderReelsVideo;
  onProgress?: (progress: GenerationProgress) => void;
  source?:'autonomous_agent';
  studioJob?: FirebaseFirestore.DocumentReference;
  studioArtworkRepair?: {
    load: (sceneIndex: number) => Promise<SocialPostImageParams['artworkRepairFeedback']>;
    save: (sceneIndex: number, feedback: NonNullable<SocialPostImageParams['artworkRepairFeedback']>) => Promise<void>;
  };
  persistStudioDraft?: (ref: FirebaseFirestore.DocumentReference, record: FirebaseFirestore.DocumentData) => Promise<void>;
} = {}) {
  const startedAt = Date.now();
  let stage: GenerationStage = 'validation';
  const progress = (next: GenerationStage) => { stage = next; dependencies.onProgress?.({ stage }); };
  try {
  progress('validation');
  const input = contentInput.parse(await readJson(request));
  let referenceRoles;try{referenceRoles=resolveReferenceRoles(input.referenceAssetIds||[],input.referenceRoles);}catch(error){throw new ApiError(400,error instanceof Error?error.message:'Peran referensi tidak valid.');}
  const carouselPlan = input.carouselPlan;
  if (carouselPlan) {
    if (input.format !== 'carousel' || dependencies.source === 'autonomous_agent' || !input.topic) {
      throw new ApiError(400, 'Rencana slide memerlukan topik dan format carousel di Studio.');
    }
    try {
      validateCarouselPlan(carouselPlan, input.referenceAssetIds || [], referenceRoles);
    } catch (error) {
      throw new ApiError(400, (error as Error).message);
    }
  }
  if (input.sourceAssetId && input.referenceAssetIds?.length) throw new ApiError(400, 'Pilih salah satu jenis sumber visual.');
  if (input.format !== 'single_post' && input.sourceAssetId) throw new ApiError(400, 'Foto Brand Vault belum didukung untuk carousel dan Reels.');
  if ((input.reelsStyle || input.reelsMusic) && input.format !== 'short_video') throw new ApiError(400, 'Gaya Reels hanya tersedia untuk video pendek.');
  const motionClipCount = reelsMotionClipCount(input.reelsMotionMode);
  if (motionClipCount > 0 && input.format !== 'short_video') throw new ApiError(400, 'Video Motion AI hanya tersedia untuk format Reels.', 'invalid_reels_motion_mode');
  const { ref, workspaceId, workspace, user } = await (dependencies.authorize || requireWorkspace)(request, input.workspaceId);
  const {contexts,context}=await resolveBusinessContext(ref,workspace,input.businessId);
  const savedBrand=context.brand;
  if (!savedBrand || savedBrand.workspaceId !== workspaceId || !savedBrand.businessName) throw new ApiError(409, 'Lengkapi Brand Brain workspace sebelum membuat konten.');
  const fingerprint=await profileFingerprint(savedBrand);
  if(input.expectedProfileFingerprint!==fingerprint)throw new ApiError(409,'Profil bisnis telah berubah di tab atau perangkat lain. Isian topik tetap ada. Muat ulang profil sebelum membuat draf.','profile_conflict');
  const selected = await ref.collection('private_meta_connections').get();
  const planId = effectiveWorkspacePlan(workspace);
  const allAccounts = readSocialAccounts(selected.docs);
  const selectedAccounts=selectDraftAccounts(allAccounts,input.selectedConnectionIds,planId);
  try{assertBusinessTargets(contexts,context.id,selectedAccounts.map(account=>account.connectionId),input.businessId===undefined&&contexts.length===1&&context.revision===0);}catch(error){throw new ApiError(409,error instanceof Error?error.message:'Akun tidak sesuai bisnis.','business_target_mismatch');}
  const connections=selectedAccounts.map(publicConnection);
  const effectiveBrand = applySelectedAccountBrand(savedBrand, selectedAccounts, allAccounts);
  let source;try{source=resolveContentSource(effectiveBrand,input);}catch(error){throw new ApiError(400,error instanceof Error?error.message:'Pilihan produk tidak valid.','invalid_offering_selection');}
  const {brand,topic}=source;
  let brandPalette:string[];
  try { brandPalette=savedBrandPalette(brand); } catch { throw new ApiError(409,'Periksa palet warna di Profil & aset, lalu simpan ulang.'); }
  const paletteParams=brandPalette.length?{brandPalette}:{};
  let businessContext;
  try { businessContext=buildVisualBusinessContext(brand,topic); } catch(error){throw new ApiError(409,error instanceof Error?error.message:'Periksa profil bisnis.','profile_context_invalid');}
  const imageContextParams={businessContext};
  if (input.sourceAssetId) {
    const record = (await ref.collection('server_assets').doc(input.sourceAssetId).get()).data();
    if (!isWorkspacePhoto(record, workspaceId) || assetBusiness(record.asset)!==context.id || record.trashedAt) throw new ApiError(404, 'Foto tidak tersedia. Pilih foto lain atau pulihkan dari Sampah.');
  }
  if (input.referenceAssetIds?.length) progress('references');
  const references = await loadContentReferences(ref, workspaceId, input.referenceAssetIds || [], dependencies.storage,context.id);
  const carousel = input.format === 'carousel';
  const scheduledEditorial = dependencies.source === 'autonomous_agent';
  const editorialSinglePost = !scheduledEditorial && input.format === 'single_post' && !input.sourceAssetId;
  const labelReference = (item: typeof references[number]) => `Ref ${references.indexOf(item) + 1}: ${item.title}`;
  const visualReferences = references.filter(item => referenceRoles[item.id] === 'visual');
  const screenshotReferences = visualReferences.filter(item => item.category === 'screenshot');
  const originalAssets=references.filter(item=>referenceRoles[item.id]!=='visual').map(item=>({id:item.id,role:referenceRoles[item.id] as 'logo'|'screenshot',bytes:item.bytes}));
  if (scheduledEditorial && brand.logoAssetId && !references.some(item => item.id === brand.logoAssetId) && !originalAssets.some(asset => asset.role === 'logo')) {
    const [logo] = await loadContentReferences(ref, workspaceId, [brand.logoAssetId], dependencies.storage, context.id);
    originalAssets.push({ id: logo.id, role: 'logo', bytes: logo.bytes });
  }
  const referenceImageParams = references.length ? {
    ...(visualReferences.length ? { referenceImages: visualReferences.map(item => item.bytes), sceneReferenceLabels: visualReferences.map(labelReference) } : {}),
    referenceInstruction: input.referenceInstruction || topic,
  } : {};
  if (references.length) progress('validation');
  const scheduledDraft=scheduledEditorial?dependencies.scheduledDraft:undefined;
  const scheduledCheckpoint = scheduledDraft?.quotaJob && scheduledDraft.assertActive && scheduledDraft.updateJob
    ? scheduledGenerationCheckpoint(workspaceId, scheduledDraft.quotaJob, scheduledDraft.assertActive,
      scheduledDraft.updateJob, () => dependencies.storage || adminBucket(), dependencies, { scheduledAt: scheduledDraft.scheduledAt })
    : undefined;
  const artworkRepair = scheduledCheckpoint?.artworkRepair || dependencies.studioArtworkRepair;
  const { scriptModel, imageModel, voiceModel, videoModel } = await resolveAdminModels(ref.firestore, workspaceId);
  const savedYtVoice = input.format === 'short_video'
    ? await resolveWorkspaceYouTubeVoice(ref, workspaceId, context.id)
    : null;
  const effectiveReelsVoice: YouTubeProductionSettings['voice'] | undefined = input.format === 'short_video'
    ? (!input.reelsVoice || input.reelsVoice === 'auto' ? savedYtVoice!.voice : input.reelsVoice)
    : undefined;
  const checkpointVoiceModel = !dependencies.generateVoice && effectiveReelsVoice
    ? (effectiveReelsVoice === 'achird'
      ? 'id-ID-Chirp3-HD-Achird'
      : `${voiceModel || DEFAULT_CONTENT_MODELS.voiceModel}:${effectiveReelsVoice}`)
    : voiceModel;
  const reelModels = {
    ...(scriptModel && scriptModel !== DEFAULT_CONTENT_MODELS.scriptModel ? { scriptModel } : {}),
    ...(imageModel && imageModel !== DEFAULT_CONTENT_MODELS.imageModel ? { imageModel } : {}),
    ...(checkpointVoiceModel && checkpointVoiceModel !== DEFAULT_CONTENT_MODELS.voiceModel ? { voiceModel: checkpointVoiceModel } : {}),
    ...(motionClipCount > 0 && videoModel && videoModel !== DEFAULT_CONTENT_MODELS.videoModel ? { videoModel } : {}),
  };
  const studioReelsStartedAt = input.format === 'short_video' && dependencies.studioJob
    ? (await dependencies.studioJob.get()).data()?.startedAt : undefined;
  const reelsCheckpointId = scheduledDraft?.quotaJob ? scheduledDraft.id
    : dependencies.studioJob ? `draft_${dependencies.studioJob.id}` : undefined;
  const reelsCheckpointAt = scheduledDraft?.scheduledAt ?? studioReelsStartedAt;
  const reelsCheckpoint = input.format === 'short_video' && !scheduledCheckpoint && reelsCheckpointId && typeof reelsCheckpointAt === 'number' && Number.isFinite(reelsCheckpointAt)
    ? scheduledReelsCheckpoint(() => dependencies.storage || adminBucket(), workspaceId, reelsCheckpointId, reelsCheckpointAt, {
      input: { ...input, explicitTopic: dependencies.scheduledExplicitTopic, references: references.map(({ id, title, category }) => ({ id, title, category })) },
      fingerprint,
      images: [...visualReferences, ...originalAssets].map(item => item.bytes),
      ...(Object.keys(reelModels).length ? { models: reelModels } : {}),
    })
    : null;
  if (input.format === 'short_video' && motionClipCount > 0) {
    await assertVideoMotionQuotaAvailable(ref, workspaceId, planId, undefined, motionClipCount);
  }
  const generationQuota = await reserveGenerationAttempt(ref, workspaceId, planId, scheduledDraft?.quotaJob ?? dependencies.studioJob);
  progress('script');
  const cachedReelsScript = await reelsCheckpoint?.loadScript();
  const generated = cachedReelsScript ?? await (scheduledCheckpoint?.generate || dependencies.generate || generateContentWithSavedAgent)({
    brand, format: input.format, source: dependencies.source || 'manual_studio', customTopic: topic,
    ...(source.focus ? { offeringFocus: source.focus } : {}),
    ...(carouselPlan ? { carouselPlan } : {}),
    vaultAssets: [], connections, planId,
    ...(references.length ? {
      referenceBrief: { titles: references.map(item => item.title), instruction: input.referenceInstruction || topic },
    } : {}),
  }, { model: scriptModel });
  if(scheduledEditorial&&!generated.draft.qualityReview.passed){await scheduledCheckpoint?.rejectScript();throw new ApiError(422,'Naskah belum lolos pemeriksaan. Veloxa perlu menyusunnya ulang.','scheduled_script_rejected');}
  const draft: ContentDraft = { ...generated.draft, id: scheduledDraft?.id ?? (dependencies.studioJob ? `draft_${input.operationId}` : `draft_${randomUUID()}`), status: generated.draft.qualityReview.passed ? 'approved' : 'draft' };
  if (input.format === 'short_video' && draft.videoScenes?.length) {
    const style = input.reelsStyle;
    if (style) draft.reelsStyle = style;
    if (style || input.reelsMusic) draft.reelsMusic = resolveReelsMusic(style ?? 'classic',input.reelsMusic);
    draft.videoScenes = draft.videoScenes.map((scene, index) => ({
      ...scene,
      ...(index === 0 ? { textOverlay: draft.title } : {}),
      ...(style ? { visualDirection: directReelsScene(style, index, scene.visualDirection) } : {}),
    }));
  }
  if (carouselPlan) {
    draft.title = carouselPlan[0].headline;
    draft.slides = carouselPlan.map(({headline, body, visualDirection}, index) => ({
      headline, body, visualDirection, slideNumber: index + 1, badgeText: `${index + 1}/5`,
    }));
  }
  draft.referenceRoles=referenceRoles;
  if(source.metadata)draft.contentSource=source.metadata;
  if(input.businessId!==undefined||contexts.length>1||context.revision>0)draft.businessId=context.id;
  draft.profileContext={fingerprint,snapshotRevision:typeof workspace.snapshotRevision==='number'?workspace.snapshotRevision:0};
  if (references.length) {
    draft.usedRealAssetIds = references.filter(item => !carouselPlan || referenceRoles[item.id] !== 'visual' || carouselPlan.some(slide => slide.assetIds.includes(item.id))).map(item => item.id);
  }
  if (references.length || carouselPlan || (carousel && input.referenceInstruction)) draft.referenceInstruction = input.referenceInstruction || topic;
  const targetBindings=selectedAccounts.map(toAccountTarget);
  draft.publishTargets=targetBindings;
  draft.targetChannels=[...new Set(targetBindings.map(target=>target.channel))];
  draft.channelStatuses=targetBindings.map(target=>({...target,status:'pending'}));
  if(input.sourceAssetId){
    draft.visualText=[brand.businessName,brand.businessName.slice(0,2).toUpperCase(),brand.city,brand.defaultCta.slice(0,48),draft.slides?.[0]?.badgeText||'CAROUSEL · FEED 4:5'];
  }else{
    const ctas=carousel?[brand.defaultCta||'Simpan']:input.format==='short_video'?[brand.defaultCta||'Simpan tips ini']:[brand.defaultCta||'Selengkapnya'];
    draft.visualText=[brand.businessName,visualWebsite(brand.websiteUrl),...ctas.map(shortVisualCta)];
  }
  if(forbiddenContentMatches(draft,brand.forbiddenWords).length)throw new GenerationStageError(new ApiError(409,'Teks visual memuat kata yang dihindari dalam profil bisnis. Periksa panduan konten dan CTA sebelum membuat ulang.','content_policy_violation'),'compositing');
  if (scheduledEditorial) {
    if (!cachedReelsScript) {
      await (scheduledCheckpoint?.verifyScript || dependencies.verifyScript || verifyScheduledScript)({ draft, brand, explicitTopic: dependencies.scheduledExplicitTopic });
    }
    draft.qualityReview = {
      ...draft.qualityReview,
      checkedAspects: { ...draft.qualityReview.checkedAspects, copyAccuracy: true },
    };
  }
  const reuseReelsMedia = !!cachedReelsScript || await reelsCheckpoint?.saveScript(generated);
  // Check the entire batch before any paid image or voice request starts. Captions and
  // Reels narration are not printed as body text and must not be judged by feed bounds.
  const visualPlan: Parameters<typeof generateSocialPostImage>[0][]=[];
  if(input.format==='short_video'){
    if(!draft.videoScenes||draft.videoScenes.length!==4)throw new ApiError(502,'Naskah Reels belum lengkap.','invalid_content_agent_response');
    visualPlan.push(...draft.videoScenes.map((scene,index)=>({businessName:brand.businessName,title:scene.textOverlay,hook:scene.voiceover,cta:index===3?brand.defaultCta||'Simpan tips ini':'',aspectRatio:'9:16' as const,visualDirection:scene.visualDirection,...imageContextParams,...paletteParams,...referenceImageParams})));
  }else if(input.format==='carousel'){
    const slides = draft.slides;
    if (!slides || slides.length !== 5) throw new ApiError(502, 'Agen konten menghasilkan jumlah slide yang tidak valid. Silakan coba lagi.', 'invalid_content_agent_response');
    const brief = input.referenceInstruction || topic;
    const slideBriefs = new Map<number, string>();
    for (const match of brief.matchAll(/\bslide\s+(\d+)\s*[:.–-]?\s*([^]*?)(?=\bslide\s+\d+\b|$)/gi)) {
      slideBriefs.set(Number(match[1]), match[2].trim());
    }
    const refNumbers = (direction: string) => new Set(Array.from(direction.matchAll(/\bref\s*(\d+)\b/gi), match => Number(match[1])));
    visualPlan.push(...slides.map((slide, index) => {
      const plannedSlide = carouselPlan?.[index];
      let slideBrief = slideBriefs.get(index + 1) || '';
      let attached: typeof visualReferences;
      let screens: typeof screenshotReferences;
      if (plannedSlide) {
        attached = visualReferences.filter(item => plannedSlide.assetIds.includes(item.id));
        screens = attached.filter(item => item.category === 'screenshot');
        slideBrief = attached.length ? `Gunakan acuan visual pada slide ini: ${attached.map(labelReference).join('; ')}.` : '';
      } else {
        const requested = refNumbers(slideBrief);
        const mentioned = requested.size ? requested : refNumbers(slide.visualDirection);
        const matching = screenshotReferences.filter(item => mentioned.has(references.indexOf(item) + 1));
        screens = mentioned.size || !screenshotReferences.length
          ? matching
          : [screenshotReferences[index % screenshotReferences.length]];
        attached = visualReferences.filter(item => item.category !== 'screenshot' || screens.includes(item));
      }
      const finalSlide = index === slides.length - 1;
      const cta = finalSlide ? brand.defaultCta || 'Simpan' : '';
      return {
        businessName: brand.businessName,
        title: slide.headline,
        hook: slide.body,
        cta: shortVisualCta(cta),
        ...(finalSlide ? {website:visualWebsite(brand.websiteUrl)} : {}),
        ...(originalAssets.some(asset=>asset.role==='logo') ? {hasOriginalLogo:true} : {}),
        carouselSlide: true,
        hasOriginalScreenshot: originalAssets.some(asset => asset.role === 'screenshot'),
        visualDirection: slide.visualDirection,
        ...imageContextParams,
        ...paletteParams,
        ...(references.length || carouselPlan || input.referenceInstruction ? {
          referenceInstruction: brief,
          ...(slideBrief ? {slideReferenceDirection: slideBrief} : {}),
          ...(attached.length ? {referenceImages: attached.map(item => item.bytes),sceneReferenceLabels: attached.map(labelReference)} : {}),
          ...(screens.length ? {screenshotReferenceLabels: screens.map(labelReference)} : {}),
        } : {}),
      };
    }));
  }else if(!input.sourceAssetId){
    const cta = brand.defaultCta || 'Selengkapnya';
    visualPlan.push({
      businessName: brand.businessName, title: draft.title, hook: draft.hook,
      cta: editorialSinglePost ? shortVisualCta(cta) : cta,
      ...imageContextParams, ...paletteParams, ...referenceImageParams,
      ...(editorialSinglePost ? {
        editorialSinglePost: true,
        website: visualWebsite(brand.websiteUrl),
        hasOriginalLogo: originalAssets.some(asset => asset.role === 'logo'),
        hasOriginalScreenshot: originalAssets.some(asset => asset.role === 'screenshot'),
        ...(screenshotReferences.length ? { screenshotReferenceLabels: screenshotReferences.map(labelReference) } : {}),
      } : {}),
    });
  }
  const studioCarousel = carousel && !scheduledEditorial;
  let carouselLayouts: Awaited<ReturnType<typeof prepareCarouselLayout>>[] = [];
  if (studioCarousel) {
    try {
      // Preserve the existing copy limits and reject overflow before an image request.
      for (const params of visualPlan) await preflightSocialVisualText({ ...params, websiteUrl: brand.websiteUrl, originalAssets });
      carouselLayouts = await Promise.all(visualPlan.map((params, index) => prepareCarouselLayout(params, index, originalAssets)));
    } catch (error) { throw new GenerationStageError(error, 'compositing'); }
  }
  if (!scheduledEditorial && input.format === 'single_post') {
    try{for(const params of visualPlan)await preflightSocialVisualText({...params,websiteUrl:brand.websiteUrl,originalAssets});}catch(error){throw new GenerationStageError(error,'compositing');}
  }
  const scheduledImageParams = (params: typeof visualPlan[number]) => ({
      ...params,
      scheduledEditorial: true,
      cta: shortVisualCta(params.cta),
      website: params.cta ? visualWebsite(brand.websiteUrl) : undefined,
      hasOriginalLogo: originalAssets.some(asset => asset.role === 'logo'),
      hasOriginalScreenshot: originalAssets.some(asset => asset.role === 'screenshot'),
  });
  const imageGenerator = scheduledCheckpoint?.renderImage || dependencies.renderImage || generateSocialPostImage;
  const render: typeof generateSocialPostImage = (params, options) =>
    imageGenerator(params, imageModel ? { ...options, model: imageModel } : options);
  const verify = scheduledCheckpoint?.verifyArtwork || dependencies.verifyArtwork || verifyScheduledArtwork;
  const repairTimeout = async (error: unknown) => {
    const budget = dependencies.scheduledRepairBudget?.() ?? 90_000;
    if (!(error instanceof ApiError) || !['scheduled_artwork_rejected', 'reels_photo_layout_unreadable'].includes(error.code) || budget < 45_000) throw error;
    await dependencies.authorize?.(request, workspaceId);
    return Math.min(90_000, budget - SCHEDULED_ARTWORK_REVIEW_BUDGET_MS);
  };
  const reelsImagePlan = input.format === 'short_video'
    ? visualPlan.map(params => ({ ...scheduledImageParams(params), scheduledEditorial })) : [];
  const reelsCopy = await prepareReelsCopyBatch(
    reelsImagePlan.map(params => ({ ...scheduledArtworkCopy(params), supporting: params.hook })),
    originalAssets.some(asset => asset.role === 'logo'),
  );
  const reelsFrames = reelsImagePlan.length
    ? reelsImagePlan.map((params, sceneIndex) => {
      const { fitted, captionLines } = reelsCopy[sceneIndex];
      if (sceneIndex === 0 && !fitted.some(block => block.key === 'headline')) {
        throw new GenerationStageError(new ApiError(422,
          'Judul pembuka Reels belum muat. Ringkas judul sambil tetap menyebut topiknya, lalu coba lagi.',
          'visual_composition_invalid'), 'compositing');
      }
      if (!scheduledEditorial && captionLines.length) {
        throw new GenerationStageError(new ApiError(422,
          'Teks Reels belum muat dengan ukuran yang nyaman dibaca. Ringkas pesannya, lalu coba lagi.',
          'visual_composition_invalid'), 'compositing');
      }
      const scheduledReelsCopyBounds = Object.fromEntries(fitted.map(({ key, box }) => [key, box]));
      if (scheduledReelsCopyBounds.headline) scheduledReelsCopyBounds.accent = reelsUnderlineArea(scheduledReelsCopyBounds.headline);
      const photoRegions = {
        ...scheduledReelsCopyBounds,
        ...(params.hasOriginalLogo ? { logo: REELS_ARTWORK.logo } : {}),
      };
      const copySweeps = Object.fromEntries(Object.entries(photoRegions).map(([key, box]) =>
        [key, reelsPhotoSweepBounds(box, sceneIndex)],
      ));
      return {
        fitted, captionLines, sceneIndex,
        params: {
          ...params, scheduledReelsPhotoOnly: true, sceneOnly: true, scheduledReelsCopyBounds,
          reelsPhotoLayout: {
            copySweeps, sceneNumber: sceneIndex + 1, seriesDirection: draft.videoScenes?.[0]?.visualDirection,
          },
        },
      };
    })
    : null;
  if (reelsFrames) fitReelsCaption(draft, [...new Set(reelsFrames.flatMap(frame => frame.captionLines))]);
  const renderReelsFrame = async ({ params, fitted, sceneIndex }: NonNullable<typeof reelsFrames>[number], fixedOverlay?: Buffer) => {
    let repairFeedback = await artworkRepair?.load(sceneIndex);
    const renderFrame = async (timeoutMs?: number, simplifyFraming = false) => {
      const artworkParams = { ...params, scheduledArtworkRepair: simplifyFraming,
        ...(repairFeedback ? { artworkRepairFeedback: repairFeedback } : {}),
      };
      let photo: Buffer;
      try {
        photo = await render(artworkParams, { timeoutMs });
      } catch (error) {
        throw new GenerationStageError(error, 'images');
      }
      if (stage !== 'compositing') progress('compositing');
      try {
        const frame = await composeReelsScene(photo, fitted, fixedOverlay, params.brandPalette, sceneIndex);
        await verify(frame.image, artworkParams, photo);
        return frame;
      } catch (error) {
        const feedback = scheduledArtworkRepairFeedback(error)
          ?? (error instanceof ApiError && error.code === 'reels_photo_layout_unreadable'
            ? { kind: 'layout' as const, description: 'Keep all text regions naturally quiet and high contrast, with faces, hands and focal objects outside them throughout camera motion.' } : undefined);
        if (feedback) {
          repairFeedback = feedback;
          await artworkRepair?.save(sceneIndex, feedback);
          await scheduledCheckpoint?.invalidateImage(artworkParams, imageModel);
          console.warn(JSON.stringify({ event: 'reels_scene_repair_requested', draftId: draft.id,
            scene: sceneIndex + 1, kind: feedback.kind }));
        }
        if (error instanceof ApiError && error.code === 'scheduled_artwork_rejected') {
          console.warn(JSON.stringify({ event: 'scheduled_reels_scene_rejected', draftId: draft.id, scene: sceneIndex + 1, reason: error.message }));
        }
        throw new GenerationStageError(error, 'compositing');
      }
    };
    if (!scheduledEditorial) {
      // The Studio route has 300s total. Leave time for visual review, encoding and persistence.
      const photoTimeLeft = () => 185_000 - (Date.now() - startedAt);
      try {
        return await renderFrame(Math.max(1, Math.min(180_000, photoTimeLeft())), !!repairFeedback);
      } catch (error) {
        const remaining = photoTimeLeft();
        if (!(error instanceof ApiError) || !['reels_photo_layout_unreadable', 'scheduled_artwork_rejected'].includes(error.code)
          || remaining < 40_000) throw error;
        return await renderFrame(Math.min(90_000, remaining), true);
      }
    }
    const budget = dependencies.scheduledRepairBudget?.() ?? 202_000;
    if (budget < 45_000) throw new ApiError(503, 'Waktu pemulihan visual Reels belum cukup.', 'scheduled_artwork_review_unavailable');
    try {
      return await renderFrame(Math.min(180_000, budget - SCHEDULED_ARTWORK_REVIEW_BUDGET_MS), !!repairFeedback || dependencies.recoverScheduledReelsArtwork === 'simplified');
    } catch (error) {
      return await renderFrame(await repairTimeout(error), true);
    }
  };
  const renderVisual = async (params: SocialPostImageParams, sceneIndex = 0): Promise<Buffer> => {
    if (scheduledEditorial) {
      const imageParams = scheduledImageParams(params);
      let repairFeedback = await artworkRepair?.load(sceneIndex);
      const renderAndReview = async (artworkParams: typeof imageParams, timeoutMs?: number) => {
        const requestParams = { ...artworkParams, ...(repairFeedback ? { artworkRepairFeedback: repairFeedback } : {}), sceneOnly: false };
        let scene: Buffer;
        try {
          scene = await render(requestParams, { timeoutMs });
        } catch (error) {
          throw new GenerationStageError(error, 'images');
        }
        if (stage !== 'compositing') progress('compositing');
        try {
          const composed = await finishEditorialCarousel(scene, originalAssets);
          await verify(composed, artworkParams, originalAssets.length ? scene : undefined);
          return composed;
        } catch (error) {
          const feedback = scheduledArtworkRepairFeedback(error);
          if (feedback) {
            repairFeedback = feedback;
            await artworkRepair?.save(sceneIndex, feedback);
            await scheduledCheckpoint?.invalidateImage(requestParams, imageModel);
          }
          throw new GenerationStageError(error, 'compositing');
        }
      };
      const budget = dependencies.scheduledRepairBudget?.();
      if (budget !== undefined && budget < 45_000) {
        throw new GenerationStageError(new ApiError(503, 'Waktu pemeriksaan visual belum cukup.', 'scheduled_artwork_review_unavailable'), 'images');
      }
      try {
        return await renderAndReview({ ...imageParams, ...(repairFeedback ? { scheduledArtworkRepair: true } : {}) }, budget === undefined ? undefined : Math.min(180_000, budget - SCHEDULED_ARTWORK_REVIEW_BUDGET_MS));
      } catch (error) {
        const timeoutMs = await repairTimeout(error);
        return await renderAndReview({ ...imageParams, scheduledArtworkRepair: true }, timeoutMs);
      }
    }

    const carouselLayout = carouselLayouts[sceneIndex];
    if (carouselLayout) {
      const adjacentDirection = sceneIndex === 3 ? visualPlan[4].visualDirection
        : sceneIndex === 4 ? visualPlan[3].visualDirection : undefined;
      const attempt = async (repair: boolean) => {
        const remaining = 205_000 - (Date.now() - startedAt);
        if (remaining < 20_000) throw new GenerationStageError(new ApiError(503,
          'Pembuatan foto carousel belum selesai. Proses yang sama akan dilanjutkan.', 'carousel_photo_review_unavailable'), 'images');
        const imageParams: SocialPostImageParams = {
          ...params, sceneOnly: true, carouselPhotoLayout: { ...carouselLayout.plan, adjacentDirection },
          ...(repair ? { artworkRepairFeedback: { kind: 'layout', description: 'Simplify the reserved surfaces and keep the objects outside them.' } } : {}),
        };
        let photo: Buffer;
        try { photo = await render(imageParams, { timeoutMs: Math.min(120_000, remaining) }); }
        catch (error) {
          throw new GenerationStageError(error instanceof ApiError ? error : new ApiError(502,
            'Gambar carousel belum dapat dibuat. Silakan coba lagi.', 'carousel_image_unavailable'), 'images');
        }
        if (stage !== 'compositing') progress('compositing');
        const frame = await composeCarouselPhoto(photo, carouselLayout);
        const verifyFrame = (candidate: typeof frame) => verify(candidate.image, {
          ...imageParams,
          carouselPhotoLayout: { ...imageParams.carouselPhotoLayout!, copyBounds: candidate.copyBounds,
            accent: candidate.accentBounds, brand: candidate.brandBounds, logo: candidate.logoBounds },
        }, candidate.photo);
        try {
          await verifyFrame(frame);
          return frame.image;
        } catch (error) {
          if (repair || scheduledArtworkRepairFeedback(error)?.kind !== 'layout' || Date.now() - startedAt >= 120_000) throw error;
          const alternate = await composeCarouselPhoto(photo, carouselLayout, true);
          if (alternate.image.equals(frame.image)) throw error;
          await verifyFrame(alternate);
          return alternate.image;
        }
      };
      try {
        return await attempt(false);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'carousel_photo_layout_unreadable' && Date.now() - startedAt < 155_000) {
          try { return await attempt(true); }
          catch (retryError) { throw retryError instanceof GenerationStageError ? retryError : new GenerationStageError(retryError, 'compositing'); }
        }
        throw error instanceof GenerationStageError ? error : new GenerationStageError(error, 'compositing');
      }
    }
    const useEditorialArtwork = params.editorialSinglePost === true;
    const scene = await render({ ...params, sceneOnly: !useEditorialArtwork });
    if (stage !== 'compositing') progress('compositing');
    try {
      if (useEditorialArtwork) return await finishEditorialCarousel(scene, originalAssets);
      const composed = await composeSocialVisual(scene, { ...params, websiteUrl: brand.websiteUrl, originalAssets });
      return await sharp(composed).resize(params.aspectRatio === '9:16' ? 720 : 1080, params.aspectRatio === '9:16' ? 1280 : 1350).jpeg({ quality: 94 }).toBuffer();
    } catch (error) {
      throw new GenerationStageError(error, 'compositing');
    }
  };
  let media: Awaited<ReturnType<typeof savePublicJpeg>>;
  let storagePaths: string[] | undefined;
  let videoStoragePath: string | undefined;
  let videoMotionQuota: VideoMotionQuota | undefined;
  if (input.format === 'short_video') {
    if (!draft.videoScenes || !reelsFrames) throw new ApiError(502, 'Naskah Reels belum lengkap.', 'invalid_content_agent_response');
    progress('media');
    const checkpoint = reuseReelsMedia ? reelsCheckpoint : null;
    const fixedOverlay = await composeReelsOriginalOverlay(originalAssets, brandPalette);
    const frames = reelsFrames.map((frame, index) => {
      const renderFrame = () => renderReelsFrame(frame, fixedOverlay);
      return checkpoint ? checkpoint.frame(index, renderFrame) : renderFrame();
    });
    const sceneLines = draft.videoScenes.map(scene => scene.voiceover.trim());
    const generateVoice = () => (dependencies.generateVoice || generateReelsVoiceover)(
      sceneLines.join(' '),
      {
        model: voiceModel,
        sceneLines,
        ...(dependencies.generateVoice ? {} : { reelsVoice: effectiveReelsVoice, delivery: savedYtVoice?.delivery }),
      },
    );
    const results = await Promise.allSettled([
      Promise.allSettled(frames).then(settled => settled.map(frame => {
        if (frame.status === 'rejected') throw frame.reason;
        return frame.value;
      })),
      scheduledCheckpoint ? scheduledCheckpoint.voice({ sceneLines, model: checkpointVoiceModel }, generateVoice)
        : checkpoint ? checkpoint.voice(generateVoice) : generateVoice(),
    ] as const);
    if(results[0].status==='rejected'&&results[0].reason instanceof GenerationStageError)throw results[0].reason;
    if (results[0].status !== 'fulfilled') throw new GenerationStageError(new ApiError(502, 'Visual Reels belum dapat dibuat. Silakan coba lagi.', 'reels_media_unavailable'), 'images');
    if (results[1].status !== 'fulfilled') throw new GenerationStageError(new ApiError(502, 'Voiceover Reels belum dapat dibuat. Silakan coba lagi.', 'reels_media_unavailable'), 'voiceover');
    const renderedFrames = results[0].value;
    const voice = results[1].value;
    const sceneVideoClips = new Map<number, Buffer>();
    if (motionClipCount > 0) {
      progress('video_motion');
      const targetIndices = input.reelsMotionMode === 'full_ai' ? [0, 1, 2, 3] : [0];
      try {
        const clips = await Promise.all(targetIndices.map(async sceneIndex => {
          const runScene = () => (dependencies.generateHeroMotion || generateReelsHeroMotion)({
            photo: renderedFrames[sceneIndex].photo,
            visualDirection: draft.videoScenes![sceneIndex].visualDirection,
            brandName: brand.businessName,
            copyBounds: reelsFrames[sceneIndex].params.scheduledReelsCopyBounds,
          }, { model: videoModel });
          const generatedClip = checkpoint ? await checkpoint.sceneVideo(sceneIndex, runScene) : await runScene();
          sceneVideoClips.set(sceneIndex, generatedClip.mp4);
          return generatedClip;
        }));
        draft.reelsMotionMode = input.reelsMotionMode;
        draft.videoMotionModel = clips[0]?.model;
      } catch (error) {
        throw new GenerationStageError(error, 'video_motion');
      }
      videoMotionQuota = await consumeVideoMotionQuota(ref, workspaceId, planId, draft.id, undefined, motionClipCount);
    }
    progress('rendering');
    if (scheduledCheckpoint && (dependencies.scheduledRepairBudget?.() ?? Infinity) < 90_000) {
      throw new GenerationStageError(new ApiError(503,
        'Gambar dan suara tersimpan. Veloxa melanjutkan penyusunan video pada proses berikutnya.',
        'scheduled_video_render_pending'), 'rendering');
    }
    const video = await (dependencies.renderVideo || renderReelsVideo)({
      images: renderedFrames.map(frame => frame.image),
      motionLayers: renderedFrames.map(({ photo, overlay }, index) => ({
        photo, overlay, ...(sceneVideoClips.get(index) ? { video: sceneVideoClips.get(index) } : {}),
      })),
      fixedOverlay,
      ...(input.reelsStyle ? { style: input.reelsStyle, objects: planReelsObjects(draft.videoScenes, businessContext, input.reelsStyle) } : {}),
      ...(draft.reelsMusic ? { music: draft.reelsMusic } : {}),
      pcm: voice.pcm, sampleRate: voice.sampleRate,
      sceneWeights: voice.sceneDurations ?? sceneLines.map(line => line.split(/\s+/).length),
      useReviewedFrames: scheduledEditorial,
    });
    progress('saving');
    media = await savePublicJpeg(workspaceId, 'renders', video.poster, dependencies.storage);
    const storedVideo = await savePublicMp4(workspaceId, video.mp4, dependencies.storage);
    videoStoragePath = storedVideo.storagePath;
    draft.renderedMedia = { url: media.url, mimeType: 'image/jpeg', width: video.width, height: video.height };
    draft.renderedVideo = { url: storedVideo.url, mimeType: 'video/mp4', width: video.width, height: video.height, durationSeconds: video.durationSeconds, voiceDisclosure: REELS_VOICE_DISCLOSURE };
    draft.videoDurationSeconds = video.durationSeconds;
    draft.voiceoverModel = voice.model;
    if (effectiveReelsVoice) draft.reelsVoice = effectiveReelsVoice;
    draft.caption = `${draft.caption}\n\n${REELS_VOICE_DISCLOSURE}`;
  } else if (input.format === 'carousel') {
    if (!draft.slides || draft.slides.length !== 5) throw new ApiError(502, 'Agen konten menghasilkan jumlah slide yang tidak valid. Silakan coba lagi.', 'invalid_content_agent_response');
    const renderImage = renderVisual;
    progress('images');
    const results = await Promise.allSettled(visualPlan.map((params,index)=>renderImage(params,index)));
    const failed=results.find(result=>result.status==='rejected');
    if(failed?.status==='rejected'){if(failed.reason instanceof GenerationStageError)throw failed.reason;throw new GenerationStageError(new ApiError(502,'Gambar carousel belum dapat dibuat. Silakan coba lagi.','carousel_image_unavailable'),'images');}
    const slideBytes = results.map(result => result.status === 'fulfilled' ? result.value : Buffer.alloc(0));
    const slideMedia: Awaited<ReturnType<typeof savePublicJpeg>>[] = [];
    progress('saving');
    for (const bytes of slideBytes) slideMedia.push(await savePublicJpeg(workspaceId, 'renders', bytes, dependencies.storage));
    storagePaths = slideMedia.map(item => item.storagePath);
    draft.renderedSlides = slideMedia.map(item => ({ url: item.url, mimeType: 'image/jpeg', width: 1080, height: 1350 }));
    media = slideMedia[0];
    draft.renderedMedia = { url: media.url, mimeType: 'image/jpeg', width: 1080, height: 1350 };
  } else {
    progress('images');
    let bytes: Buffer;
    if (input.sourceAssetId) {
    const base = sharp(Buffer.from(buildRenderedVisualSvg({ brand, draft })), { limitInputPixels: 5_000_000 });
    const asset = (await ref.collection('server_assets').doc(input.sourceAssetId).get()).data();
    if (!isWorkspacePhoto(asset, workspaceId) || asset.trashedAt) throw new ApiError(404, 'Foto tidak tersedia. Pilih foto lain atau pulihkan dari Sampah.');
    const [source] = await (dependencies.storage || adminBucket()).file(asset.storagePath).download();
    const photo = await sharp(source, { limitInputPixels: 30_000_000 }).resize(888, 280, { fit: 'cover' }).toBuffer();
    base.composite([{ input: photo, left: 96, top: 220 }]);
    draft.usedRealAssetIds = [input.sourceAssetId];
    bytes = await base.jpeg({ quality: 92 }).toBuffer();
    } else {
      bytes = await renderVisual(visualPlan[0]);
    }
    progress('saving');
    media = await savePublicJpeg(workspaceId, 'renders', bytes, dependencies.storage);
    draft.renderedMedia = { url: media.url, mimeType: 'image/jpeg', width: 1080, height: 1350 };
  }
  draft.aiCost = estimateStudioCost({
    format: input.format,
    reelsMotionMode: draft.reelsMotionMode,
    reelsVoice: draft.reelsVoice,
    scriptModel,
    imageModel,
    voiceModel: draft.voiceoverModel || voiceModel,
    videoModel: draft.videoMotionModel || videoModel,
    hasSourceAsset: Boolean(input.sourceAssetId),
    scriptChars: draft.videoScenes?.reduce((sum, scene) => sum + scene.voiceover.length, 0),
    engineMode: generated.engineMode,
  });
  const targetAccounts = Object.fromEntries(draft.publishTargets.map(target => [target.channel, target.accountId]));
  const targetProviders = Object.fromEntries(selected.docs.map(doc => doc.data() as StoredMetaConnection).filter(connection => draft.targetChannels.includes(connection.channel)).map(connection => [connection.channel, getMetaLoginProvider(connection.loginProvider)]));
  const draftRef=ref.collection('social_drafts').doc(draft.id);
  const record=JSON.parse(JSON.stringify({ draft, targetBindings, targetAccounts, targetProviders, storagePath: media.storagePath, ...(storagePaths ? { storagePaths } : {}), ...(videoStoragePath ? { videoStoragePath } : {}), createdBy: user.uid, createdAt: Date.now(),...(input.operationId?{operationId:input.operationId}:{}), engineMode: generated.engineMode, profileFingerprint:fingerprint, snapshotRevision:draft.profileContext.snapshotRevision, forbiddenWordsAtGeneration:brand.forbiddenWords }));
  if(scheduledDraft)await scheduledDraft.persist(draftRef,record);
  else if (dependencies.persistStudioDraft) await dependencies.persistStudioDraft(draftRef, record);
  else await draftRef.create(record);
  await scheduledCheckpoint?.remove();
  if (reuseReelsMedia) await reelsCheckpoint?.remove();
  return { draft, engineMode: generated.engineMode, generationQuota, ...(videoMotionQuota ? { videoMotionQuota } : {}) };
  } catch (error) {
    if (error instanceof GenerationStageError) throw error;
    // Preserve input-validation HTTP semantics; all provider/storage failures are stage-scoped.
    if (stage === 'validation') throw error;
    throw new GenerationStageError(error, stage);
  }
}

export async function listSocialContent(request: Request, workspaceId: unknown) {
  const { ref, workspace, workspaceId: authorizedWorkspaceId } = await requireWorkspace(request, workspaceId);
  const planId = effectiveWorkspacePlan(workspace);
  const [docs, publicationQuota, generationQuota, videoMotionQuota, preferredVoice] = await Promise.all([
    ref.collection('social_drafts').orderBy('createdAt', 'desc').limit(50).get(),
    readPublicationQuota(ref, planId),
    generationQuotaStatus(ref, authorizedWorkspaceId, planId),
    videoMotionQuotaStatus(ref, authorizedWorkspaceId, planId),
    resolveWorkspaceYouTubeVoice(ref, authorizedWorkspaceId),
  ]);
  return { drafts: docs.docs.map(doc => doc.data().draft as ContentDraft), planId, quotaUsed: publicationQuota.used, publicationQuota, generationQuota, videoMotionQuota, preferredReelsVoice: preferredVoice.voice };
}

export async function listBrandPhotos(request: Request, workspaceId: unknown, includeTrash = false,selectedBusiness:unknown='primary') {
  return listWorkspacePhotos(request, workspaceId, includeTrash,{},selectedBusiness);
}
