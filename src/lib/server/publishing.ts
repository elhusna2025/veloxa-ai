import { z } from 'zod';
import {REELS_SPEC} from '../reels-spec';
import { forbiddenContentMatches } from '../content-policy';
import { assertBusinessTargets, draftBusiness } from '../business-context';
import { resolveBusinessContext } from './business-contexts';
import { adminBucket, adminDb } from './firebase';
import { hasWorkspaceAccess, requireWorkspace } from './auth';
import { ApiError, readJson } from './http';
import { isVerifiedAdmin } from '../veloxa-workspace-policy';
import { wibMonth } from './clock';
import { assertPublicationCapacity, incrementPublicationUsage, monthlyPublicationUsage, readPublicationQuota, releasePublicationUsage } from './publication-quota';
import { decryptMetaToken } from './meta-crypto';
import { MetaRequestError, publishMetaImage, getMetaLoginProvider, type MetaConnection } from './meta-graph';
import { publishMetaCarousel } from './meta-carousel';
import { publishMetaReel } from './meta-reels';
import { REELS_VOICE_DISCLOSURE } from './reels-voice';
import { SUBSCRIPTION_PLANS } from '../veloxa-engine';
import { effectiveWorkspacePlan, isFreeTrialExpired } from '../subscription';
import { readSocialAccounts, connectionIdSchema, type StoredAccount } from './social-accounts';
import { MAX_PUBLISH_ACCOUNTS } from '../social-account-identity';
import { storedAccountTargets, assertTargetBinding, selectDraftAccounts, toAccountTarget, type AccountTarget } from './social-targets';
import type { ContentDraft } from '../veloxa-types';
import { confirmedReceiptAt, type PublishReceipt } from './publication-receipt';
export type { PublishReceipt } from './publication-receipt';
const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const publishInput = z.object({
  workspaceId: z.string(),
  draftId: z.string().regex(/^draft_[a-zA-Z0-9_-]+$/),
  selectedConnectionIds: z.array(connectionIdSchema).min(1).max(MAX_PUBLISH_ACCOUNTS).refine(ids => new Set(ids).size === ids.length).optional(),
}).strict();

export function publicationState(receipts: PublishReceipt[]): ContentDraft['status'] {
  if (receipts.length && receipts.every(receipt => receipt.status === 'published')) return 'published';
  if (receipts.some(receipt => receipt.status === 'unknown')) return 'needs_attention';
  return receipts.some(receipt => receipt.status === 'published') ? 'partially_published' : 'publish_failed';
}

export function draftPublicationResult(draft:ContentDraft,targets:AccountTarget[],receipts:PublishReceipt[],state:ContentDraft['status'],confirmedAt=new Date()){
  return clean({
    ...draft,
    status:state,
    publishedAtWib:state==='published'&&receipts.every(receipt=>!receipt.providerContainerId||!!receipt.publishedAt)
      ? confirmedAt.toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB':undefined,
    channelStatuses:targets.map(target=>{
      const receipt=receipts.find(item=>item.connectionId===target.connectionId);
      return {...target,status:receipt?.status||'pending',permalink:receipt?.permalink,publishedAt:receipt?.publishedAt,note:receipt?.error};
    }),
  });
}

export async function publishSocialContent(request: Request, dependencies: {
  authorize?: typeof requireWorkspace;
  database?: ReturnType<typeof adminDb>;
  storage?: ReturnType<typeof adminBucket>;
  publisher?: typeof publishMetaImage;
  carouselPublisher?: typeof publishMetaCarousel;
  reelPublisher?: typeof publishMetaReel;
  decrypt?: typeof decryptMetaToken;
  /** Server-side continuation of an autonomous draft; never retry unknown or permanent outcomes. */
  retryTransientFailures?: boolean;
  stopOnUnknown?: boolean;
  autonomyRun?: string;
  persistReceipt?: (receipt:PublishReceipt,receipts:PublishReceipt[],remainingTargets:string[])=>Promise<void>;
  now?:()=>number;
} = {}) {
  const input = publishInput.parse(await readJson(request));
  const { ref, user } = await (dependencies.authorize || requireWorkspace)(request, input.workspaceId);
  const db = dependencies.database || adminDb();
  const draftRef = ref.collection('social_drafts').doc(input.draftId);
  const jobRef = ref.collection('publish_jobs').doc(input.draftId);
  const stored = (await draftRef.get()).data();
  const draft = stored?.draft as ContentDraft | undefined;
  const validMedia = draft?.format === 'single_post'
    ? !!draft.renderedMedia && typeof stored?.storagePath === 'string' && stored.storagePath.startsWith(`workspaces/${ref.id}/renders/`)
    : draft?.format === 'short_video'
      ? !!draft.renderedVideo && draft.renderedVideo.mimeType === 'video/mp4' && draft.renderedVideo.width === 720 && draft.renderedVideo.height === 1280
        && Number.isFinite(draft.renderedVideo.durationSeconds) && draft.renderedVideo.durationSeconds >= REELS_SPEC.minDurationSeconds - 0.15 && draft.renderedVideo.durationSeconds <= REELS_SPEC.maxDurationSeconds
        && draft.renderedVideo.voiceDisclosure === REELS_VOICE_DISCLOSURE && draft.caption.includes(REELS_VOICE_DISCLOSURE)
        && typeof stored?.videoStoragePath === 'string' && stored.videoStoragePath.startsWith(`workspaces/${ref.id}/renders/`) && stored.videoStoragePath.endsWith('.mp4')
        && (() => { try { return new URL(draft.renderedVideo.url).protocol === 'https:'; } catch { return false; } })()
      : draft?.format === 'carousel' && Array.isArray(draft.renderedSlides) && draft.renderedSlides.length === 5
      && Array.isArray(stored?.storagePaths) && stored.storagePaths.length === 5
      && stored.storagePaths.every((path: unknown) => typeof path === 'string' && path.startsWith(`workspaces/${ref.id}/renders/`))
      && draft.renderedSlides.every(slide => {
        if (!slide || slide.mimeType !== 'image/jpeg' || slide.width !== 1080 || slide.height !== 1350 || typeof slide.url !== 'string') return false;
        try { return new URL(slide.url).protocol === 'https:'; } catch { return false; }
      });
  if (!stored || !draft || draft.workspaceId !== ref.id || !validMedia) throw new ApiError(409, 'Buat media final post tunggal, carousel, atau Reels di Studio Veloxa sebelum menerbitkan.');
  if (!draft.qualityReview.passed) throw new ApiError(409, 'Konten belum lolos pemeriksaan teks. Perbaiki draf terlebih dahulu.');
  const caption = [draft.caption, draft.hashtags.join(' ')].filter(Boolean).join('\n\n');
  if ([...caption].length > 2200) throw new ApiError(400, 'Caption dan hashtag melebihi 2.200 karakter.');
  let targets = storedAccountTargets(stored, draft);
  let activeDraft: ContentDraft = draft;

  const nowFn = dependencies.now || Date.now;
  const claim = await db.runTransaction(async tx => {
    const [jobSnap, wsSnap] = await tx.getAll(jobRef, ref);
    const accounts=readSocialAccounts((await tx.get(ref.collection('private_meta_connections'))).docs);
    const job = jobSnap.data();
    const workspace = wsSnap.data();
    if (!workspace || !hasWorkspaceAccess(user.uid, workspace, isVerifiedAdmin(user))) throw new ApiError(403, 'Akses workspace telah berubah.');
    const planId = effectiveWorkspacePlan(workspace);
    const stalePreDispatch = job?.state === 'processing' && job?.phase === 'preparing' && typeof job?.startedAt === 'number' && job.startedAt + 10 * 60_000 < nowFn();
    if ((job?.state === 'processing' && !stalePreDispatch) || job?.state === 'needs_attention' || dependencies.retryTransientFailures&&job?.state==='queued') throw new ApiError(409, 'Publikasi sedang diproses atau hasilnya perlu diperiksa di akun Meta. Jangan kirim ulang.', 'delivery_in_progress');
    const receipts = ((job?.receipts || []) as PublishReceipt[]).map(receipt=>{
      const matches=targets.filter(target=>receipt.connectionId?target.connectionId===receipt.connectionId:target.channel===receipt.channel);
      if(matches.length!==1)throw new ApiError(409,'Riwayat publikasi perlu diperiksa sebelum mengirim ulang.','delivery_unknown');
      return {...receipt,connectionId:matches[0].connectionId,accountId:matches[0].accountId,accountName:matches[0].accountName,handle:matches[0].handle};
    });
    if (job?.state === 'published') return { alreadyPublished: true, receipts, planId };
    const {contexts,context}=await resolveBusinessContext(ref,workspace,draftBusiness(activeDraft),tx);
    const currentWords:unknown=context.brand.forbiddenWords;
    const generatedWords=stored.forbiddenWordsAtGeneration??[];
    if(!Array.isArray(currentWords)||!Array.isArray(generatedWords)||[...currentWords,...generatedWords].some(word=>typeof word!=='string'))throw new ApiError(409,'Daftar kata yang dihindari belum valid. Periksa profil bisnis.');
    if(forbiddenContentMatches(activeDraft,[...currentWords,...generatedWords]).length)throw new ApiError(409,'Konten memuat kata yang dihindari dalam profil bisnis. Perbaiki atau buat draf baru sebelum menerbitkan.','content_policy_violation');
    let targetsChanged = false;
    if (input.selectedConnectionIds && !dependencies.retryTransientFailures && job?.state !== 'queued') {
      const chosen = selectDraftAccounts(accounts, input.selectedConnectionIds, planId);
      try {
        assertBusinessTargets(
          contexts,
          context.id,
          chosen.map(account => account.connectionId),
          !activeDraft.businessId && contexts.length === 1 && context.revision === 0,
        );
      } catch (error) {
        throw new ApiError(409, error instanceof Error ? error.message : 'Akun tidak sesuai bisnis.', 'business_target_mismatch');
      }
      const nextTargets: AccountTarget[] = [];
      for (const receipt of receipts) {
        if (receipt.status === 'published') {
          const existingTarget = targets.find(item => item.connectionId === receipt.connectionId);
          if (existingTarget) nextTargets.push(existingTarget);
        }
      }
      for (const account of chosen) {
        if (!nextTargets.some(item => item.connectionId === account.connectionId)) {
          nextTargets.push(toAccountTarget(account));
        }
      }
      targets = nextTargets;
      targetsChanged = true;
      activeDraft = {
        ...activeDraft,
        publishTargets: nextTargets,
        targetChannels: [...new Set(nextTargets.map(item => item.channel))],
        channelStatuses: nextTargets.map(target => {
          const existing = receipts.find(item => item.connectionId === target.connectionId);
          return existing
            ? { ...target, status: existing.status, permalink: existing.permalink, publishedAt: existing.publishedAt, note: existing.error }
            : { ...target, status: 'pending' };
        }),
      };
    }
    const remainingTargets:string[]=job?.state==='queued'
      ? z.array(z.string()).max(50).parse(job.remainingTargets)
      : targets.filter(target=>dependencies.retryTransientFailures
        ? receipts.some(receipt=>receipt.connectionId===target.connectionId&&receipt.status==='failed'&&receipt.retryable===true)
        : !receipts.some(receipt=>receipt.connectionId===target.connectionId&&receipt.status==='published')).map(target=>target.connectionId);
    if(new Set(remainingTargets).size!==remainingTargets.length||remainingTargets.some(id=>!targets.some(target=>target.connectionId===id)))throw new ApiError(409,'Antrean tujuan publikasi tidak valid.','delivery_unknown');
    if(dependencies.retryTransientFailures&&!remainingTargets.length)return { alreadyPublished: false, nothingToRetry: true, receipts, planId };
    for(const target of targets){
      // Continuations record an unavailable destination as its own failure in the loop below.
      // A single disconnected account must not hold the remaining approved queue hostage.
      if(job?.state==='queued')continue;
      if(!remainingTargets.includes(target.connectionId))continue;
      if(receipts.some(receipt=>receipt.connectionId===target.connectionId&&receipt.status==='published'))continue;
      assertTargetBinding(accounts.find(account=>account.connectionId===target.connectionId),target);
      try{assertBusinessTargets(contexts,context.id,[target.connectionId],!activeDraft.businessId&&contexts.length===1&&context.revision===0);}catch(error){throw new ApiError(409,error instanceof Error?error.message:'Akun tidak sesuai bisnis.','business_target_mismatch');}
    }
    const plan = SUBSCRIPTION_PLANS[planId];
    if (targets.some(target => !plan.allowedChannels.includes(target.channel))) throw new ApiError(403, 'Kanal tidak termasuk dalam paket workspace.');
    let reservedMonth = job?.reservedMonth;
    let reservedDay = job?.reservedDay ?? null;
    if (!job?.quotaReserved) {
      const quota = await readPublicationQuota(ref, planId, tx);
      if (quota.limit !== null && isFreeTrialExpired(workspace)) {
        throw new ApiError(402, 'Masa uji coba gratis telah berakhir. Aktifkan paket berbayar untuk menerbitkan konten.', 'trial_expired');
      }
      assertPublicationCapacity(quota);
      incrementPublicationUsage(tx, ref, quota);
      reservedMonth = quota.month;
      reservedDay = quota.day;
    }
    tx.set(jobRef, { state: 'processing', phase: 'preparing', receipts, remainingTargets, quotaReserved: true, reservedMonth, reservedDay, startedAt: nowFn(), requestedBy: user.uid, autonomyRun:dependencies.autonomyRun??null }, { merge: true });
    if (targetsChanged) {
      tx.update(draftRef, {
        targetBindings: targets,
        targetAccounts: Object.fromEntries(targets.map(target => [target.channel, target.accountId])),
        draft: clean({ ...activeDraft, status: 'publishing' }),
      });
    } else {
      tx.update(draftRef, { 'draft.status': 'publishing' });
    }
    return { alreadyPublished: false, receipts, remainingTargets, planId };
  });
  const quotaStatus = async () => {
    const publicationQuota = await readPublicationQuota(ref, claim.planId).catch(() => null);
    // A status read must not turn a confirmed remote send into a failed response.
    if (publicationQuota) return { quotaUsed: publicationQuota.used, publicationQuota };
    const fallback = await monthlyPublicationUsage(ref, wibMonth()).get().catch(() => null);
    const used = fallback?.data()?.count;
    return typeof used === 'number' && Number.isSafeInteger(used) && used >= 0 ? { quotaUsed: used } : {};
  };
  if (claim.alreadyPublished) return { draft: { ...activeDraft, status: 'published' as const }, receipts: claim.receipts, hasMore:false, pendingAccounts:0, ...await quotaStatus() };
  if (claim.nothingToRetry) return { draft:{...activeDraft,status:publicationState(claim.receipts)}, receipts:claim.receipts, hasMore:false, pendingAccounts:0, ...await quotaStatus() };

  const receipts:PublishReceipt[] = [...claim.receipts];
  const remainingTargets=[...(claim.remainingTargets||[])];
  const now=dependencies.now||Date.now;const batchStarted=now();let processed=0;
  // Every successful remote send is persisted before moving to the next channel.
  // A lost response or a worker crash blocks automatic retry rather than risking duplicate posts.
  for (const target of targets.filter(target=>remainingTargets.includes(target.connectionId))) {
    // Bound each request; the client resumes the persisted queue without resending receipts.
    if(processed>=3||(processed>0&&now()-batchStarted>=60_000))break;
    processed++;
    const channel=target.channel;
    if (receipts.some(receipt => receipt.connectionId === target.connectionId && receipt.status === 'published')) continue;
    const previous = receipts.findIndex(receipt => receipt.connectionId === target.connectionId);
    if (previous >= 0) receipts.splice(previous, 1);
    let receipt: PublishReceipt;
    let dispatched = false;
    let loadingMedia = false;
    let connection: StoredAccount | undefined;
    try {
      connection=readSocialAccounts((await ref.collection('private_meta_connections').get()).docs).find(account=>account.connectionId===target.connectionId);
      assertTargetBinding(connection,target);
      const loginProvider=target.loginProvider;
      const storage = dependencies.storage || adminBucket();
      loadingMedia = true;
      const mediaBytes = draft.format === 'carousel'
        ? await Promise.all(stored.storagePaths.map(async (path: string) => (await storage.file(path).download())[0]))
        : [(await storage.file(draft.format === 'short_video' ? stored.videoStoragePath : stored.storagePath).download())[0]];
      loadingMedia = false;
      // Media loading may take time: honor a disconnect/provider change immediately before dispatch.
      connection=readSocialAccounts((await ref.collection('private_meta_connections').get()).docs).find(account=>account.connectionId===target.connectionId);
      assertTargetBinding(connection,target);
      const latestWorkspace=(await ref.get()).data();
      if(!latestWorkspace||!hasWorkspaceAccess(user.uid,latestWorkspace,isVerifiedAdmin(user)))throw new ApiError(403,'Akses workspace telah berubah.');
      const business=await resolveBusinessContext(ref,latestWorkspace,draftBusiness(draft));
      try{assertBusinessTargets(business.contexts,business.context.id,[target.connectionId],!draft.businessId&&business.contexts.length===1&&business.context.revision===0);}catch(error){throw new ApiError(409,error instanceof Error?error.message:'Akun telah dipindahkan ke bisnis lain.','business_target_mismatch');}
      if(forbiddenContentMatches(draft,[...business.context.brand.forbiddenWords,...(stored.forbiddenWordsAtGeneration||[])]).length)throw new ApiError(409,'Konten tidak sesuai panduan bisnis terbaru.','content_policy_violation');
      const token = (dependencies.decrypt || decryptMetaToken)(connection!.encryptedToken, ref.id);
      if (!dependencies.persistReceipt && typeof jobRef.update === 'function') {
        await jobRef.update({ phase: 'dispatching' });
      }
      dispatched = true;
      const result = draft.format === 'short_video'
        ? await (dependencies.reelPublisher || publishMetaReel)({ channel, loginProvider, accountId: connection!.accountId, token, videoUrl: draft.renderedVideo!.url, videoBytes: mediaBytes[0], caption })
        : draft.format === 'carousel'
        ? await (dependencies.carouselPublisher || publishMetaCarousel)({ channel, loginProvider, accountId: connection!.accountId, token, images: draft.renderedSlides!.map((slide, index) => ({ imageUrl: slide.url, imageBytes: mediaBytes[index] })), caption })
        : await (dependencies.publisher || publishMetaImage)({ channel, loginProvider, accountId: connection!.accountId, token, imageUrl: draft.renderedMedia!.url, imageBytes: mediaBytes[0], caption });
      receipt = { channel, status: 'published', ...result, publishedAt: new Date().toISOString() };
    } catch (error) {
      if (error instanceof MetaRequestError && [10, 190, 200].includes(error.providerCode || 0) && connection) {
        await ref.collection('private_meta_connections').doc(connection.storageId).update({ expiresAt: Date.now() - 1 }).catch(() => undefined);
        await ref.collection('connections').doc(connection.storageId).update({ connected: false, oauthMode: 'pending_review' }).catch(() => undefined);
      }
      const status=error instanceof MetaRequestError && error.uncertain ? 'unknown' : error instanceof ApiError || !dispatched ? 'failed' : 'unknown';
      const retryable=status==='failed'&&(error instanceof MetaRequestError&&error.transient||error instanceof ApiError&&error.code==='autonomy_send_not_started'||loadingMedia&&error instanceof Error&&'code'in error&&[408,429,500,502,503,504,'ECONNRESET','ETIMEDOUT','EAI_AGAIN'].some(code=>code===error.code));
      receipt = { channel, status, ...(retryable?{retryable:true}:{}), error: error instanceof ApiError ? error.message : dispatched ? 'Hasil publikasi belum dapat dipastikan. Periksa akun sebelum mencoba ulang.' : 'Media atau koneksi belum dapat dibaca. Belum ada konten dikirim ke kanal ini.' };
    }
    receipt={...receipt,connectionId:target.connectionId,accountId:target.accountId,accountName:target.accountName,handle:target.handle};
    receipts.push(clean(receipt));
    remainingTargets.splice(remainingTargets.indexOf(target.connectionId),1);
    try {
      if(dependencies.persistReceipt)await dependencies.persistReceipt(receipt,receipts,remainingTargets);
      else await jobRef.update({ receipts, remainingTargets, ...confirmedReceiptAt(receipts) });
    }
    catch { throw new ApiError(409, 'Hasil kirim belum tersimpan. Periksa akun Meta sebelum mencoba ulang.', 'delivery_unknown'); }
    if (receipt.status === 'published') {
      await ref.collection('private_meta_connections').doc(connection!.storageId).update({ lastPublishedAt: receipt.publishedAt }).catch(() => undefined);
      await ref.collection('connections').doc(connection!.storageId).update({ lastPublishedAt: receipt.publishedAt }).catch(() => undefined);
    }
    if(dependencies.stopOnUnknown&&receipt.status==='unknown')break;
  }
  const hasMore=remainingTargets.length>0&&!receipts.some(receipt=>receipt.status==='unknown');
  const state:ContentDraft['status']=receipts.some(receipt=>receipt.status==='unknown')?'needs_attention':hasMore?'publish_queued':publicationState(receipts);
  const updated=draftPublicationResult(activeDraft,targets,receipts,state);
  await db.runTransaction(async tx => {
    const job = (await tx.get(jobRef)).data()!;
    if(dependencies.autonomyRun&&(job?.state!=='processing'||job.autonomyRun!==dependencies.autonomyRun))throw new ApiError(409,'Proses publikasi sudah berpindah.','delivery_unknown');
    // Definitive failure on every channel releases the reservation; unknown delivery keeps it.
    if (state === 'publish_failed' && job.quotaReserved) {
      await releasePublicationUsage(tx, ref, job);
      tx.update(jobRef, { quotaReserved: false });
    }
    tx.update(jobRef, { state:hasMore?'queued':state, remainingTargets, completedAt:hasMore?null:Date.now() });
    tx.update(draftRef, { draft: updated });
  });
  return { draft: updated, receipts, hasMore, pendingAccounts:remainingTargets.length, ...await quotaStatus() };
}
