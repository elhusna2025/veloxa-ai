'use client';
import dynamic from 'next/dynamic';
import { VeloxaSelect } from '@/components/VeloxaSelect';

import React, { useEffect, useRef, useState } from 'react';
import type { ReelsStyle, ReelsMusic } from '@/lib/reels-style';
import type { ContentIntent, ContentSourceMode } from '@/lib/content-source';
import { VeloxaBusinessSwitcher } from '@/components/VeloxaBusinessSwitcher';
import { isPublishingAccount } from '@/lib/first-post-guide';
import { acceptServerWorkspaceRevision } from '@/lib/veloxa-firestore-repo';
import { PRIMARY_BUSINESS, BUSINESS_DAYS, assetBusiness, draftBusiness, businessAccounts, type BusinessContext, type BusinessSchedule } from '@/lib/business-context';
import type { ContentReferenceRoles } from '@/lib/content-reference-roles';
import { profileFingerprint } from '@/lib/profile-fingerprint';
import { normalizeBrandProfile } from '@/lib/veloxa-brand-profile';
import { socialConnectionId, withConnectionPlaceholders } from '@/lib/social-account-identity';
import type { CarouselPlan } from '@/lib/carousel-plan';
import { VeloxaStudioModePicker } from '@/components/VeloxaStudioModePicker';
import { consumeYouTubeUploadReturnIntent } from '@/lib/youtube-upload-client';
import { ContentGenerationError, type GenerationQuota, type GenerationFeedback, type GenerationStage, type VideoMotionQuota } from '@/lib/content-generation';
import type { PublicationQuota } from '@/lib/server/publication-quota';
import { useRouter } from 'next/navigation';
import {
  BRAND_PRESETS,
  SUBSCRIPTION_PLANS,
} from '@/lib/veloxa-engine';
import {
  getInitialLocalFirstTelemetry,
  type LocalFirstTelemetry,
} from '@/lib/veloxa-local-first';
import {
  buildRealInitialWorkspaceSnapshot,
  getDefaultFirebaseConnectionConfig,
  loadSavedFirebaseConfig,
  loadWorkspaceSnapshotFromStore,
  syncWorkspaceSnapshotToStore,
  type VeloxaFirebaseConnectionConfig,
} from '@/lib/veloxa-firestore-repo';
import {
  INITIAL_AUTONOMY_CONFIG,
  INITIAL_CHANNEL_CONNECTIONS,
  INITIAL_META_ADS_ACCOUNT,
} from '@/lib/veloxa-seed-data';
import {
  downloadDraftPosterSvg,
  speakDraftVoiceoverIndonesian,
} from '@/lib/veloxa-visual-renderer';
import {
  consumePendingRegistrationBrand,
  signInWithEmailPasswordOrRegister,
  signInWithGooglePopup,
  signOutVeloxaUser,
  subscribeToFirebaseAuthChanges,
  type VeloxaAuthenticatedUser,
} from '@/lib/veloxa-auth';
import {
  VELOXA_LOCALES,
  loadSavedVeloxaLocale,
  saveVeloxaLocale,
  type VeloxaLocale,
} from '@/lib/veloxa-i18n';
import { VeloxaSocialAccountsPanel as VeloxaMetaConnections } from '@/components/VeloxaSocialAccountsPanel';
import { VeloxaYouTubeConnectionPanel } from '@/components/VeloxaYouTubeConnectionPanel';
import { createVeloxaContent, veloxaApi } from '@/lib/veloxa-api-client';
import { subscribeToMobileOAuthDeepLinks } from '@/lib/veloxa-mobile-bridge';
import { VeloxaPublicLanding } from '@/components/VeloxaPublicLanding';
import { VeloxaPublicHeader } from '@/components/VeloxaPublicHeader';
import { VeloxaWorkspaceOverview } from '@/components/VeloxaWorkspaceOverview';
import { VeloxaWorkspaceShell, WORKSPACE_NAVIGATION } from '@/components/VeloxaWorkspaceShell';
import workspaceStyles from '@/components/VeloxaWorkspace.module.css';
import { WorkspaceLanguage, workspaceTranslator } from '@/lib/veloxa-workspace-copy';
import { workspaceCatalog } from '@/lib/workspace-catalog';
import type {
  AutonomyConfig,
  BrandProfile,
  BrandVaultAsset,
  BusinessCategory,
  ChannelConnectionState,
  ContentDraft,
  ContentFormat,
  EventCampaign,
  MetaAdCampaignPlan,
  MetaAdsAccountConnection,
  ReelsMotionMode,
  SocialChannelId,
  SubscriptionPlanId,
  VeloxaRole,
} from '@/lib/veloxa-types';
import { X } from 'lucide-react';

const VeloxaSuperAdmin = dynamic(() => import('@/components/VeloxaSuperAdmin').then(m => m.VeloxaSuperAdmin));
const VeloxaBillingDialog = dynamic(() => import('@/components/VeloxaBillingDialog').then(m => m.VeloxaBillingDialog));
const VeloxaBrandWorkspace = dynamic(() => import('@/components/VeloxaBrandWorkspace').then(m => m.VeloxaBrandWorkspace));
const VeloxaBusinessSchedule = dynamic(() => import('@/components/VeloxaBusinessSchedule').then(m => m.VeloxaBusinessSchedule));
const VeloxaBusinessAds = dynamic(() => import('@/components/VeloxaBusinessAds').then(m => m.VeloxaBusinessAds));
const VeloxaStudioComposer = dynamic(() => import('@/components/VeloxaStudioComposer').then(m => m.VeloxaStudioComposer));
const CinematicAdStudio = dynamic(() => import('@/components/CinematicAdStudio'));
const CinematicStudio = dynamic(() => import('@/components/CinematicStudio'));
const VeloxaYouTubeStudio = dynamic(() => import('@/components/VeloxaYouTubeProductionStudio').then(m => m.VeloxaYouTubeProductionStudio));
const PublishReviewDialog = dynamic(() => import('@/components/PublishReviewDialog'));
const StudioDraftCollection = dynamic(() => import('@/components/StudioDraftCollection').then(m => m.StudioDraftCollection));

type UserTabId = 'overview' | 'brand_vault' | 'studio' | 'autonomy' | 'meta_ads';

const CHANNEL_META: Record<
  SocialChannelId,
  { label: string; shortLabel: string; badgeClass: string; supportsPhoto: boolean; supportsVideo: boolean }
> = {
  instagram: {
    label: 'Instagram (Reels & Feed)',
    shortLabel: 'Instagram',
    badgeClass: 'bg-white text-neutral-700 border-neutral-200',
    supportsPhoto: true,
    supportsVideo: true,
  },
  facebook: {
    label: 'Facebook Page & Reels',
    shortLabel: 'Facebook',
    badgeClass: 'bg-white text-neutral-700 border-neutral-200',
    supportsPhoto: true,
    supportsVideo: true,
  },
  tiktok: {
    label: 'TikTok (Video & Photo Mode)',
    shortLabel: 'TikTok',
    badgeClass: 'bg-white text-neutral-700 border-neutral-200',
    supportsPhoto: true,
    supportsVideo: true,
  },
  youtube_shorts: {
    label: 'YouTube Shorts (9:16)',
    shortLabel: 'YT Shorts',
    badgeClass: 'bg-white text-neutral-700 border-neutral-200',
    supportsPhoto: false,
    supportsVideo: true,
  },
};

export default function VeloxaAiPlatformPage() {
  const router = useRouter();
  const [activeRole, setActiveRole] = useState<VeloxaRole>('user');
  const [activeTab, setActiveTab] = useState<UserTabId>('overview');

  // Multi-tenant workspace state
  const [workspaceBrand, setWorkspaceBrand] = useState<BrandProfile>(BRAND_PRESETS.running_event);
  const [businesses,setBusinesses]=useState<BusinessContext[]>([]);
  const [activeBusinessId,setActiveBusinessId]=useState(PRIMARY_BUSINESS);
  const [businessesReady,setBusinessesReady]=useState(false);
  const [businessError,setBusinessError]=useState('');
  const [managingBusiness, setManagingBusiness] = useState(false);
  const [businessSaving,setBusinessSaving]=useState(false);
  const [profileDirty,setProfileDirty]=useState(false);
  const [profileBusy,setProfileBusy]=useState(false);
  const [youtubeBusy, setYoutubeBusy] = useState(false);
  const [youtubeDirty, setYoutubeDirty] = useState(false);
  const [adsDirty, setAdsDirty] = useState(false);
  const [studioPlanDirty, setStudioPlanDirty] = useState(false);
  const [studioMode, setStudioMode] = useState<'social' | 'youtube' | 'cinematic' | 'commercial'>('social');
  const [uploadReturn, setUploadReturn] = useState<{ workspaceId: string; businessId: string; status: 'authorized' | 'failed' } | null>(null);
  const [adsSourceDraft,setAdsSourceDraft]=useState<ContentDraft|undefined>();
  const activeBusiness:BusinessContext=businesses.find(item=>item.id===activeBusinessId)||{id:PRIMARY_BUSINESS,revision:0,brand:workspaceBrand,connectionIds:[],schedule:{connectionIds:[],timesWib:['08:00','19:00'],days:[...BUSINESS_DAYS]}};
  const brand=activeBusiness.id===PRIMARY_BUSINESS?workspaceBrand:activeBusiness.brand;
  const [activePlanId, setActivePlanId] = useState<SubscriptionPlanId>('free_trial');
  const [postsUsedThisMonth, setPostsUsedThisMonth] = useState<number>(0);
  const [publicationQuota, setPublicationQuota] = useState<PublicationQuota | null>(null);
  const [connections, setConnections] = useState<ChannelConnectionState[]>(INITIAL_CHANNEL_CONNECTIONS.map(connection => ({ ...connection, connected: false, handle: '', accountName: 'Belum Terhubung', followerCount: 0, tokenExpiresAt: null, oauthMode: 'disconnected', lastPublishedAt: null })));
  const [connectionsVerified, setConnectionsVerified] = useState(false);
  const [selectedConnectionIds,setSelectedConnectionIds]=useState<string[]>([]);
  useEffect(()=>{setSelectedConnectionIds([]);},[brand.workspaceId,activeBusinessId]);
  useEffect(()=>{if(connectionsVerified)setSelectedConnectionIds(previous=>previous.filter(id=>activeBusiness.connectionIds.includes(id)&&connections.some(account=>account.connectionId===id&&account.connected)));},[connections,connectionsVerified,activeBusinessId,activeBusiness.connectionIds.join(',')]);
  const [metaAccount, setMetaAccount] = useState<MetaAdsAccountConnection>(INITIAL_META_ADS_ACCOUNT);
  const [workspaceAssets, setWorkspaceAssets] = useState<BrandVaultAsset[]>([]);
  const vaultAssets=workspaceAssets.filter(asset=>assetBusiness(asset)===activeBusinessId);
  const activeConnections=businessAccounts(activeBusiness,connections);
  const [autonomyConfig, setAutonomyConfig] = useState<AutonomyConfig>(INITIAL_AUTONOMY_CONFIG);
  const [eventCampaigns, setEventCampaigns] = useState<EventCampaign[]>([]);
  const [drafts, setDrafts] = useState<ContentDraft[]>([]);
  const [contentHistoryReady, setContentHistoryReady] = useState(false);
  const [metaAdCampaigns, setMetaAdCampaigns] = useState<MetaAdCampaignPlan[]>([]);

  // Studio form state
  const [studioSourceMode,setStudioSourceMode]=useState<ContentSourceMode>('manual');
  const [studioOfferingIds,setStudioOfferingIds]=useState<string[]>([]);
  const [studioContentIntent,setStudioContentIntent]=useState<ContentIntent>('auto');
  const [studioFormat, setStudioFormat] = useState<ContentFormat>('single_post');
  const [reelsMusic, setReelsMusic] = useState<ReelsMusic>('auto');
  const [reelsStyle, setReelsStyle] = useState<ReelsStyle>('classic');
  const [reelsMotionMode, setReelsMotionMode] = useState<ReelsMotionMode>('standard');
  const [reelsVoice, setReelsVoice] = useState<'auto' | import('@/lib/youtube-production').YouTubeProductionSettings['voice']>('auto');
  const [preferredReelsVoice, setPreferredReelsVoice] = useState<import('@/lib/youtube-production').YouTubeProductionSettings['voice']>('achird');
  const [isCreatingContent, setIsCreatingContent] = useState(false);
  const [generationQuota, setGenerationQuota] = useState<GenerationQuota | null>(null);
  const [videoMotionQuota, setVideoMotionQuota] = useState<VideoMotionQuota | null>(null);
  const [generationFeedback, setGenerationFeedback] = useState<GenerationFeedback | null>(null);
  const generationAttempt = useRef<object | null>(null);
  const hydrationEpoch = useRef(0);
  const [isWorkspaceLoading, setIsWorkspaceLoading] = useState(false);
  const [publishingDraftId, setPublishingDraftId] = useState<string | null>(null);
  const [publishReviewDraftId, setPublishReviewDraftId] = useState<string | null>(null);
  const [publishReviewConnectionIds, setPublishReviewConnectionIds] = useState<string[]>([]);
  const [reviewOAuthAccounts, setReviewOAuthAccounts] = useState(false);
  const [startAddingSocialAccount, setStartAddingSocialAccount] = useState(false);
  const [selectedReferenceIds, setSelectedReferenceIds] = useState<string[]>([]);
  const [referenceInstruction, setReferenceInstruction] = useState('');
  const [referenceRoles, setReferenceRoles] = useState<ContentReferenceRoles>({});
  useEffect(() => { setSelectedReferenceIds([]); setReferenceRoles({}); setReferenceInstruction('');setStudioTopic('');setStudioSourceMode('manual');setStudioOfferingIds([]);setStudioContentIntent('auto');setReelsMotionMode('standard');setReelsStyle('classic');setReelsMusic('auto');setReelsVoice('auto');setProfileDirty(false);setProfileBusy(false);setAdsSourceDraft(undefined);setPublishReviewDraftId(null);setGenerationFeedback(null); }, [brand.workspaceId,activeBusinessId]);
  const [studioTopic, setStudioTopic] = useState<string>('');
  useEffect(()=>{setStudioOfferingIds(previous=>previous.filter(id=>brand.offerings.some(item=>item.id===id)));},[brand.offerings]);
  const [studioFilter, setStudioFilter] = useState<'all' | 'draft' | 'published' | 'attention'>('all');
  const studioCollectionHeading = useRef<HTMLHeadingElement>(null);
  const focusStudioCollection = useRef(false);
  useEffect(() => {
    if (activeTab !== 'studio' || studioMode !== 'social' || !focusStudioCollection.current) return;
    focusStudioCollection.current = false;
    studioCollectionHeading.current?.focus();
  }, [activeTab, studioMode]);

  // Super Admin & Local-First Telemetry state
  const [firebaseCfg, setFirebaseCfg] = useState<VeloxaFirebaseConnectionConfig>(() =>
    getDefaultFirebaseConnectionConfig(),
  );
  const [, setLocalTelemetry] = useState<LocalFirstTelemetry>(() =>
    getInitialLocalFirstTelemetry(),
  );
  const [statusBanner, setStatusBanner] = useState<string>(
    '',
  );

  // Stage 1-5 Native <dialog> Modal Refs (modern-web-guidance: dialog)
  const onboardingDialogRef = useRef<HTMLDialogElement | null>(null);
  const oauthDialogRef = useRef<HTMLDialogElement | null>(null);
  const authDialogRef = useRef<HTMLDialogElement | null>(null);
  const logoutConfirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const hasHydratedCloudWorkspaceRef = useRef<string | null>(null);

  // Stage 5A & 5B: Production Authentication, Role Separation & Global i18n State
  const [locale, setLocale] = useState<VeloxaLocale>('id');
  const [authUser, setAuthUser] = useState<VeloxaAuthenticatedUser | null>(null);
  useEffect(() => { generationAttempt.current = null; setIsCreatingContent(false); setGenerationFeedback(null); setGenerationQuota(null); setVideoMotionQuota(null); }, [authUser?.uid, brand.workspaceId]);

  const [authEmailInput, setAuthEmailInput] = useState<string>('');
  const [authPasswordInput, setAuthPasswordInput] = useState<string>('');

  const handleSelectLocale = (nextLocale: VeloxaLocale) => {
    setLocale(nextLocale);
    saveVeloxaLocale(nextLocale);
  };

  // Stage 1: New Business Onboarding Form State
  const [onboardBusinessName, setOnboardBusinessName] = useState<string>('');
  const [onboardCity, setOnboardCity] = useState<string>('Bandung');
  const [onboardCategory, setOnboardCategory] = useState<BusinessCategory>('cafe_fnb');
  const [onboardOfferingTitle, setOnboardOfferingTitle] = useState<string>('');
  const [onboardOwnerEmail, setOnboardOwnerEmail] = useState<string>('owner@bisnisbaru.id');
  const [onboardPlanId, setOnboardPlanId] = useState<SubscriptionPlanId>('growth_1000k');

  // Stage 2: Studio Voiceover Playback State
  const [playingVoiceoverDraftId, setPlayingVoiceoverDraftId] = useState<string | null>(null);

  // Stage 3: OAuth State
  const [editingChannel, setEditingChannel] = useState<SocialChannelId>('facebook');
  const [youTubeCallbackStatus, setYouTubeCallbackStatus] = useState<{ workspaceId: string; businessId: string | null; status: 'authorized' | 'failed' } | null>(null);

  const [billingOpen, setBillingOpen] = useState(false);

  const applyCallbackParamsRef = useRef<(params: URLSearchParams) => void>(() => {});
  const processOAuthReturnParams = (
    params: URLSearchParams,
    targetWsId: string,
    userUid: string,
    knownBusinesses: BusinessContext[] | null,
    cleanHistory?: () => void,
  ) => {
    let dirtyUrl = false;
    if (params.get('billing') === 'return') {
      setActiveRole('user');
      setBillingOpen(true);
      params.delete('billing');
      dirtyUrl = true;
    }
    const adsCallback = params.get('metaAds');
    if (adsCallback === 'connected' || adsCallback === 'failed') {
      setActiveTab('meta_ads');
      setStatusBanner(adsCallback === 'connected'
        ? 'Koneksi iklan Meta tersimpan. Periksa akun iklan untuk bisnis aktif.'
        : 'Koneksi iklan belum berhasil. Periksa izin akun iklan di Meta Ads.');
      params.delete('metaAds');
      dirtyUrl = true;
    }
    if (params.has('meta') || params.has('instagram')) {
      const directInstagram = params.has('instagram');
      setEditingChannel(directInstagram ? 'instagram' : 'facebook');
      setReviewOAuthAccounts(true);
      setStatusBanner((directInstagram ? params.get('instagram') : params.get('meta')) === 'failed'
        ? 'Koneksi belum berhasil. Periksa izin akun dan coba kembali.'
        : 'Periksa daftar akun yang diverifikasi server, lalu pilih akun tujuan workspace ini.');
      oauthDialogRef.current?.showModal();
      params.delete('meta'); params.delete('instagram');
      dirtyUrl = true;
    }
    const uploadCallback = params.get('youtube_upload');
    if (uploadCallback === 'authorized' || uploadCallback === 'failed') {
      const returnBusinessId = consumeYouTubeUploadReturnIntent(targetWsId);
      if (returnBusinessId && knownBusinesses?.some(item => item.id === returnBusinessId)) {
        setActiveBusinessId(returnBusinessId);
        try { sessionStorage.setItem(`veloxa:business:${userUid}:${targetWsId}`, returnBusinessId); } catch { /* Selection is already restored for this page. */ }
        setActiveRole('user');
        setActiveTab('studio');
        setStudioMode('youtube');
        setUploadReturn({ workspaceId: targetWsId, businessId: returnBusinessId, status: uploadCallback });
      } else {
        setStatusBanner('Bisnis asal izin unggah belum dapat dipulihkan. Pilih bisnis yang digunakan saat memberi izin, lalu tinjau di YouTube Studio.');
      }
      params.delete('youtube_upload');
      dirtyUrl = true;
    }
    const youTubeCallback = params.get('youtube');
    if (youTubeCallback === 'authorized' || youTubeCallback === 'failed') {
      let returnBusinessId: string | null = null;
      const intentKey = `veloxa:youtube:return:${targetWsId}`;
      try {
        const intent = JSON.parse(sessionStorage.getItem(intentKey) || 'null');
        sessionStorage.removeItem(intentKey);
        const now = Date.now();
        const knownBusiness = knownBusinesses?.some(item => item.id === intent?.businessId);
        if (intent?.workspaceId === targetWsId && typeof intent.businessId === 'string' && Number.isFinite(intent.createdAt) && intent.createdAt <= now && now - intent.createdAt <= 15 * 60_000 && knownBusiness) {
          returnBusinessId = intent.businessId;
          setActiveBusinessId(intent.businessId);
          sessionStorage.setItem(`veloxa:business:${userUid}:${targetWsId}`, intent.businessId);
        }
      } catch { /* No valid intent: inspect only the active business; never save a channel automatically. */ }
      setYouTubeCallbackStatus({ workspaceId: targetWsId, businessId: returnBusinessId, status: youTubeCallback });
      setReviewOAuthAccounts(false);
      setStartAddingSocialAccount(false);
      setStatusBanner(youTubeCallback === 'failed'
        ? 'Izin YouTube belum berhasil atau dibatalkan. Periksa bisnis aktif dan hubungkan kembali jika diperlukan.'
        : returnBusinessId
          ? 'Tinjau channel YouTube untuk bisnis ini, lalu simpan jika sesuai. Koneksi belum disimpan otomatis.'
          : 'Pilih bisnis yang digunakan saat memberi izin Google, lalu tinjau channel YouTube. Koneksi belum disimpan otomatis.');
      oauthDialogRef.current?.showModal();
      params.delete('youtube');
      dirtyUrl = true;
    }
    if (dirtyUrl) cleanHistory?.();
  };
  applyCallbackParamsRef.current = (params: URLSearchParams) => {
    if (!authUser) return;
    processOAuthReturnParams(params, workspaceBrand.workspaceId, authUser.uid, businessesReady ? businesses : null);
  };

  useEffect(() => {
    setLocale(loadSavedVeloxaLocale());
    const savedCfg = loadSavedFirebaseConfig();
    setFirebaseCfg(savedCfg);

    const applySnapshotToState = (snap: NonNullable<Awaited<ReturnType<typeof loadWorkspaceSnapshotFromStore>>['snapshot']>) => {
      setWorkspaceBrand(snap.brand);setActiveBusinessId(PRIMARY_BUSINESS);setBusinessesReady(false);setBusinesses([]);
      setActivePlanId(snap.activePlanId);
      setPostsUsedThisMonth(snap.postsUsedThisMonth);
      setConnections(snap.connections);
      setMetaAccount({ ...snap.metaAccount, connected: false });
      setWorkspaceAssets(snap.vaultAssets);
      setAutonomyConfig({ ...snap.autonomyConfig, enabled: false });
      setEventCampaigns(snap.eventCampaigns);
      setDrafts(snap.drafts);
      setMetaAdCampaigns(snap.metaAdCampaigns);
      hasHydratedCloudWorkspaceRef.current = snap.brand.workspaceId;
    };

    const hydrateForAuthenticatedUser = async (user: VeloxaAuthenticatedUser, epoch: number) => {
      if (!user.isSuperAdmin && user.onboardingCompleted === false) {
        router.push('/onboarding');
        return;
      }

      setConnectionsVerified(false);
      const targetWsId =
        user.activeWorkspaceId || `ws_${encodeURIComponent(user.uid)}`;

      const { snapshot: cloudSnap, telemetry } = await loadWorkspaceSnapshotFromStore(
        targetWsId,
        savedCfg,
        { forceCloudPull: true },
      );
      if (epoch !== hydrationEpoch.current) return;
      setLocalTelemetry(telemetry);

      if (cloudSnap) {
        applySnapshotToState(cloudSnap);
      } else {
        const builtSnap = buildRealInitialWorkspaceSnapshot({
          workspaceId: targetWsId,
          businessName: user.businessName || user.displayName || 'Bisnis Anda',
          city: user.city || 'Jakarta',
          category: user.category || 'cafe_fnb',
          targetAudience: user.targetAudience,
          brandTone: user.brandTone,
          selectedChannels: user.selectedChannels,
          planId: user.subscriptionPlanId || 'free_trial',
          ownerName: user.displayName,
          ownerEmail: user.email,
        });
        applySnapshotToState(builtSnap);
        void syncWorkspaceSnapshotToStore(builtSnap, savedCfg, { forceCloudPush: true });
      }

      const [metaResult, contentResult, mediaResult, businessResult, eventsResult, adPlansResult] = await Promise.allSettled([
        veloxaApi<{ connections: ChannelConnectionState[] }>(`/api/veloxa/meta/accounts?workspaceId=${encodeURIComponent(targetWsId)}`),
        veloxaApi<{ drafts: ContentDraft[]; quotaUsed: number; planId?: SubscriptionPlanId; publicationQuota?: PublicationQuota; generationQuota?: GenerationQuota; videoMotionQuota?: VideoMotionQuota; preferredReelsVoice?: import('@/lib/youtube-production').YouTubeProductionSettings['voice'] }>(`/api/veloxa/content?workspaceId=${encodeURIComponent(targetWsId)}`),
        veloxaApi<{ assets: BrandVaultAsset[] }>(`/api/veloxa/media?workspaceId=${encodeURIComponent(targetWsId)}&includeTrash=1`),
        veloxaApi<{businesses:BusinessContext[]}>(`/api/veloxa/businesses?workspaceId=${encodeURIComponent(targetWsId)}`),
        veloxaApi<{ events: EventCampaign[] }>(`/api/veloxa/events?workspaceId=${encodeURIComponent(targetWsId)}`),
        veloxaApi<{ plans: MetaAdCampaignPlan[] }>(`/api/veloxa/meta-ads/plans?workspaceId=${encodeURIComponent(targetWsId)}`),
      ]);
      if (epoch !== hydrationEpoch.current) return;
      const resourceIssues: string[] = [];
      if (metaResult.status === 'fulfilled') {
        const meta = metaResult.value;
        setConnectionsVerified(true);
        setConnections(withConnectionPlaceholders(meta.connections,INITIAL_CHANNEL_CONNECTIONS));
      } else {
        // Keep the last known account metadata. A failed check is not a disconnect.
        setConnectionsVerified(false);
        resourceIssues.push('Status akun sosial belum dapat diperiksa. Muat ulang halaman untuk mencoba lagi.');
      }
      if (contentResult.status === 'fulfilled') {
        const content = contentResult.value;
        if (content.planId) setActivePlanId(content.planId);
        setDrafts(previous => [...content.drafts, ...previous.filter(draft => !content.drafts.some(item => item.id === draft.id)).map(draft => draft.renderedMedia ? draft : { ...draft, status: 'draft' as const, publishedAtWib: undefined, channelStatuses: draft.channelStatuses.map(item => ({ channel: item.channel, status: 'pending' as const })) })].slice(0, 50));
        setPostsUsedThisMonth(content.quotaUsed); setPublicationQuota(content.publicationQuota ?? null); setGenerationQuota(content.generationQuota || null); setVideoMotionQuota(content.videoMotionQuota || null);
        if (content.preferredReelsVoice) setPreferredReelsVoice(content.preferredReelsVoice);
        setContentHistoryReady(true);
      } else resourceIssues.push('Koleksi konten belum dapat diperbarui.');
      if (eventsResult.status === 'fulfilled') setEventCampaigns(eventsResult.value.events);
      if (adPlansResult.status === 'fulfilled') setMetaAdCampaigns(adPlansResult.value.plans);
      if (businessResult.status==='fulfilled'){setBusinesses(businessResult.value.businesses);try{const saved=sessionStorage.getItem(`veloxa:business:${user.uid}:${targetWsId}`);if(saved&&businessResult.value.businesses.some(item=>item.id===saved))setActiveBusinessId(saved);}catch{ /* Storage is optional. */ }setBusinessesReady(true);setBusinessError('');}else{setBusinessesReady(false);setBusinessError('Daftar bisnis belum dapat dimuat.');resourceIssues.push('Muat ulang daftar bisnis sebelum membuat konten.');}
      if (mediaResult.status === 'fulfilled') setWorkspaceAssets(previous=>[...previous.filter(asset=>assetBusiness(asset)!==PRIMARY_BUSINESS),...mediaResult.value.assets]);
      else {
        setWorkspaceAssets([]); setSelectedReferenceIds([]);
        resourceIssues.push('Galeri foto belum dapat dimuat. Coba Muat ulang di Profil & aset.');
      }
      if (resourceIssues.length) setStatusBanner(resourceIssues.join(' '));
      if (epoch !== hydrationEpoch.current) return;
      const callback = new URL(window.location.href);
      processOAuthReturnParams(
        callback.searchParams,
        targetWsId,
        user.uid,
        businessResult.status === 'fulfilled' ? businessResult.value.businesses : null,
        () => window.history.replaceState({}, '', callback.toString()),
      );
    };

    const pendingReg = consumePendingRegistrationBrand();

    if (pendingReg) {
      setStatusBanner(
        'Profil bisnis sudah tersimpan. Selamat datang di Veloxa!',
      );
    }

    let active = true;
    const unsubAuth = subscribeToFirebaseAuthChanges((fbUser) => {
      if (!active) return;
      const epoch = ++hydrationEpoch.current;
      setIsWorkspaceLoading(!!fbUser);
      setAuthUser(fbUser);setBusinessesReady(false);setBusinesses([]);setActiveBusinessId(PRIMARY_BUSINESS);setProfileDirty(false);setProfileBusy(false);
      setStudioMode('social');setYoutubeBusy(false);setYoutubeDirty(false);setUploadReturn(null);
      setContentHistoryReady(false);
      setPublicationQuota(null);
      setGenerationQuota(null);
      setManagingBusiness(false);
      setActiveRole(fbUser?.isSuperAdmin ? 'admin' : 'user');
      if (fbUser) void hydrateForAuthenticatedUser(fbUser, epoch).catch(error => {
        if (active && epoch === hydrationEpoch.current) setStatusBanner('Workspace belum dapat dimuat.');
      }).finally(() => { if (active && epoch === hydrationEpoch.current) setIsWorkspaceLoading(false); });
      else hasHydratedCloudWorkspaceRef.current = null;
    }, () => setStatusBanner('Sesi belum dapat diverifikasi.'));

    const unsubDeepLinks = subscribeToMobileOAuthDeepLinks(params => applyCallbackParamsRef.current(params));

    return () => { active = false; hydrationEpoch.current++; unsubAuth(); unsubDeepLinks(); };
  }, [router]);

  useEffect(() => {
    if (!authUser || hasHydratedCloudWorkspaceRef.current !== brand.workspaceId) {
      return;
    }
    void syncWorkspaceSnapshotToStore(
      {
        brand:workspaceBrand,
        activePlanId,
        postsUsedThisMonth,
        connections,
        metaAccount,
        vaultAssets:workspaceAssets.filter(asset => !asset.trashedAt).slice(0, 100),
        autonomyConfig,
        eventCampaigns:eventCampaigns.slice(0, 25),
        drafts:drafts.slice(0, 50),
        metaAdCampaigns:metaAdCampaigns.slice(0, 25),
        tenants: [],
        updatedAtIso: new Date().toISOString(),
      },
      firebaseCfg,
    ).then((res) => {
      setLocalTelemetry(res.telemetry);
      if(res.conflict) setStatusBanner('Perubahan belum tersinkron. Periksa koneksi, lalu coba lagi.');
    });
  }, [
    authUser,
    workspaceBrand,
    activePlanId,
    postsUsedThisMonth,
    connections,
    metaAccount,
    workspaceAssets,
    autonomyConfig,
    eventCampaigns,
    drafts,
    metaAdCampaigns,
    firebaseCfg,
  ]);

  const currentPlan = SUBSCRIPTION_PLANS[activePlanId];

  const handleForceCloudSync = async () => {
    const res = await syncWorkspaceSnapshotToStore(
      {
        brand:workspaceBrand,
        activePlanId,
        postsUsedThisMonth,
        connections,
        metaAccount,
        vaultAssets:workspaceAssets.filter(asset => !asset.trashedAt).slice(0, 100),
        autonomyConfig,
        eventCampaigns:eventCampaigns.slice(0, 25),
        drafts:drafts.slice(0, 50),
        metaAdCampaigns:metaAdCampaigns.slice(0, 25),
        tenants: [],
        updatedAtIso: new Date().toISOString(),
      },
      firebaseCfg,
      { forceCloudPush: true },
    );
    setLocalTelemetry(res.telemetry);
    setStatusBanner(
      res.syncedToFirestore
        ? 'Data berhasil disinkronkan.'
        : 'Perubahan belum tersinkron. Periksa koneksi, lalu coba lagi.',
    );
  };

  const handleCompleteNewBusinessOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    onboardingDialogRef.current?.close();
    router.push(authUser ? '/onboarding' : '/register');
  };

  const canLeaveYouTubeStudio = () => {
    if (youtubeBusy) {
      setStatusBanner((studioMode === 'cinematic' || studioMode === 'commercial') ? 'Tunggu proses film selesai atau batalkan ekspor.' : 'Tunggu proses YouTube selesai sebelum berpindah.');
      return false;
    }
    if (youtubeDirty) {
      setStatusBanner((studioMode === 'cinematic' || studioMode === 'commercial') ? 'Simpan draf film atau batalkan perubahan sebelum berpindah.' : 'Tinjau atau buang isian unggahan YouTube sebelum berpindah.');
      return false;
    }
    return true;
  };
  const studioDirty = Boolean(
    studioTopic.trim() ||
    selectedReferenceIds.length > 0 ||
    referenceInstruction.trim() ||
    studioOfferingIds.length > 0 ||
    studioPlanDirty,
  );
  const navigateWorkspace = (tab: UserTabId) => {
    if (tab !== activeTab && !canLeaveYouTubeStudio()) return false;
    if (profileDirty && ['brand_vault', 'autonomy'].includes(activeTab) && tab !== activeTab) {
      setStatusBanner('Simpan atau batalkan perubahan sebelum berpindah halaman.');
      return false;
    }
    if (activeTab === 'meta_ads' && adsDirty && tab !== activeTab) {
      setStatusBanner('Simpan atau reset isian rancangan iklan sebelum berpindah halaman.');
      return false;
    }
    setActiveTab(tab);
    return true;
  };
  const changeStudioMode = (mode: 'social' | 'youtube' | 'cinematic' | 'commercial') => {
    if (mode === studioMode) return true;
    if (!canLeaveYouTubeStudio()) return false;
    if (studioPlanDirty) {
      setStatusBanner('Terapkan, tutup, atau reset rencana carousel yang sedang dibuka sebelum mengganti studio.');
      return false;
    }
    if (isCreatingContent || businessSaving || publishingDraftId) {
      setStatusBanner('Tunggu proses Content Studio selesai sebelum mengganti studio.');
      return false;
    }
    setStudioMode(mode);
    setStatusBanner('');
    return true;
  };
  const openSocialStudio = () => {
    if (studioMode === 'youtube' && !canLeaveYouTubeStudio()) return false;
    if (!navigateWorkspace('studio')) return false;
    return changeStudioMode('social');
  };
  const openStudioWithFormat = (format: ContentFormat) => {
    if (!openSocialStudio()) return;
    setStudioFormat(format);
    setStudioFilter('all');
  };
  const businessLocked = isWorkspaceLoading || isCreatingContent || Boolean(publishingDraftId) || businessSaving || profileDirty || profileBusy || youtubeBusy || youtubeDirty || studioDirty || adsDirty;
  const hasUnsavedWorkspaceWork = Boolean(
    authUser && (profileDirty || youtubeDirty || ((studioMode === 'cinematic' || studioMode === 'commercial') && youtubeBusy) || adsDirty || studioDirty || isCreatingContent || businessSaving || Boolean(publishingDraftId)),
  );
  useEffect(() => {
    if (!hasUnsavedWorkspaceWork) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedWorkspaceWork]);
  const selectBusiness=(id:string)=>{if(businessLocked||!businessesReady||!businesses.some(item=>item.id===id))return;hydrationEpoch.current++;try{sessionStorage.setItem(`veloxa:business:${authUser?.uid}:${workspaceBrand.workspaceId}`,id);}catch{ /* Storage is optional. */ }setUploadReturn(null);setActiveBusinessId(id);setStatusBanner('');};
  const reloadBusinesses=async()=>{const epoch=hydrationEpoch.current;const result=await veloxaApi<{businesses:BusinessContext[]}>(`/api/veloxa/businesses?workspaceId=${encodeURIComponent(workspaceBrand.workspaceId)}`);if(epoch!==hydrationEpoch.current)return;setBusinesses(result.businesses);setBusinessesReady(true);setBusinessError('');};
  const saveBusinessChanges=async(patch:{connectionIds?:string[];profile?:BrandProfile;schedule?:BusinessSchedule;expectedProfileFingerprint?:string})=>{
    if(!businessesReady)throw new Error('Muat ulang daftar bisnis terlebih dahulu.');const epoch=hydrationEpoch.current;setBusinessSaving(true);
    try{const result=await veloxaApi<{businesses:BusinessContext[];workspaceSnapshotRevision?:number}>('/api/veloxa/businesses',{method:'PATCH',body:JSON.stringify({workspaceId:workspaceBrand.workspaceId,businessId:activeBusinessId,expectedRevision:activeBusiness.revision,...patch})});if(epoch!==hydrationEpoch.current)throw new Error('Bisnis telah berubah. Muat ulang untuk memeriksa hasil.');if(patch.profile&&activeBusinessId===PRIMARY_BUSINESS){if(result.workspaceSnapshotRevision===undefined)throw new Error('Revisi profil utama belum dapat diverifikasi. Muat ulang halaman.');acceptServerWorkspaceRevision(workspaceBrand.workspaceId,result.workspaceSnapshotRevision);setWorkspaceBrand(result.businesses.find(item=>item.id===PRIMARY_BUSINESS)!.brand);}setBusinesses(result.businesses);}finally{setBusinessSaving(false);}
  };
  const createNewBusiness=async(name:string)=>{const epoch=hydrationEpoch.current;setBusinessSaving(true);try{const result=await veloxaApi<{businesses:BusinessContext[];businessId:string}>('/api/veloxa/businesses',{method:'POST',body:JSON.stringify({workspaceId:workspaceBrand.workspaceId,name})});if(epoch!==hydrationEpoch.current)return;setBusinesses(result.businesses);hydrationEpoch.current++;try{sessionStorage.setItem(`veloxa:business:${authUser?.uid}:${workspaceBrand.workspaceId}`,result.businessId);}catch{ /* Storage is optional. */ }setActiveBusinessId(result.businessId);setActiveTab('brand_vault');setStatusBanner('Bisnis dibuat. Lengkapi profil dan tautkan akun sosial yang sesuai.');}finally{setBusinessSaving(false);}};
  const handleSaveBrandProfile=async(value:BrandProfile)=>{if(!businessesReady||value.workspaceId!==workspaceBrand.workspaceId||(value.businessId||PRIMARY_BUSINESS)!==activeBusinessId)throw new Error('Bisnis berubah. Buka kembali profil yang ingin disimpan.');const epoch=hydrationEpoch.current;const expectedProfileFingerprint=activeBusinessId===PRIMARY_BUSINESS?await profileFingerprint(workspaceBrand):undefined;if(epoch!==hydrationEpoch.current)throw new Error('Bisnis berubah.');await saveBusinessChanges({profile:normalizeBrandProfile(value),...(expectedProfileFingerprint?{expectedProfileFingerprint}:{})});};
  const handleReloadBrandPhotos = async () => {
    const epoch=hydrationEpoch.current;const id=activeBusinessId;
    const result=await veloxaApi<{assets:BrandVaultAsset[]}>(`/api/veloxa/media?workspaceId=${encodeURIComponent(workspaceBrand.workspaceId)}&businessId=${encodeURIComponent(id)}&includeTrash=1`);
    if(epoch!==hydrationEpoch.current)throw new Error('Bisnis berubah. Buka kembali galeri foto.');
    setWorkspaceAssets(previous=>[...previous.filter(asset=>assetBusiness(asset)!==id),...result.assets]);setSelectedReferenceIds(previous=>previous.filter(key=>result.assets.some(asset=>asset.id===key&&!asset.trashedAt)));
  };
  const handleUploadBrandPhoto = async (file: File, title: string,kind?:import('@/lib/asset-kind').AssetKindMetadata) => {
    if(!businessesReady)throw new Error('Daftar bisnis belum tersedia.');const epoch=hydrationEpoch.current;
    const form=new FormData();form.set('workspaceId',workspaceBrand.workspaceId);form.set('businessId',activeBusinessId);form.set('file',file);form.set('title',title);if(kind){form.set('category',kind.category);form.set('customCategoryLabel',kind.customCategoryLabel);}
    const result=await veloxaApi<{asset:BrandVaultAsset}>('/api/veloxa/media',{method:'POST',body:form});
    if(epoch!==hydrationEpoch.current)throw new Error('Bisnis berubah. Buka kembali galeri foto.');setWorkspaceAssets(previous=>[result.asset,...previous.filter(asset=>asset.id!==result.asset.id)]);return result.asset;
  };
  const handleAssetMetadata=async(asset:BrandVaultAsset,kind:import('@/lib/asset-kind').AssetKindMetadata)=>{const epoch=hydrationEpoch.current;const result=await veloxaApi<{asset:BrandVaultAsset}>('/api/veloxa/media/category',{method:'PATCH',body:JSON.stringify({workspaceId:workspaceBrand.workspaceId,businessId:activeBusinessId,assetId:asset.id,expectedRevision:asset.metadataRevision||0,...kind})});if(epoch!==hydrationEpoch.current)throw new Error('Bisnis berubah. Buka kembali galeri.');setWorkspaceAssets(previous=>previous.map(item=>item.id===asset.id?result.asset:item));return result.asset;};
  const handleAssetState = async (assetId:string,action:'trash'|'restore')=>{const epoch=hydrationEpoch.current;const result=await veloxaApi<{asset:BrandVaultAsset}>('/api/veloxa/media',{method:'PATCH',body:JSON.stringify({workspaceId:workspaceBrand.workspaceId,businessId:activeBusinessId,assetId,action})});if(epoch!==hydrationEpoch.current)throw new Error('Bisnis berubah. Buka kembali galeri.');setWorkspaceAssets(previous=>previous.map(asset=>asset.id===assetId?result.asset:asset));if(action==='trash')setSelectedReferenceIds(previous=>previous.filter(id=>id!==assetId));};
  useEffect(()=>{let active=true;const epoch=hydrationEpoch.current;if(authUser&&businessesReady)void handleReloadBrandPhotos().catch(error=>{if(active&&epoch===hydrationEpoch.current)setStatusBanner('Galeri foto belum dapat dimuat. Coba Muat ulang di Profil & aset.');});return()=>{active=false;};},[authUser?.uid,activeBusinessId,businessesReady]);

  const handleOpenOAuthConfigModal = (channel: SocialChannelId) => {
    if (!canLeaveYouTubeStudio()) return;
    setEditingChannel(channel);
    oauthDialogRef.current?.showModal();
  };

  const handleEmailSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const user = await signInWithEmailPasswordOrRegister({ email: authEmailInput, password: authPasswordInput });
      setAuthUser(user); setActiveRole(user.isSuperAdmin ? 'admin' : 'user'); authDialogRef.current?.close();
      if (!user.onboardingCompleted && !user.isSuperAdmin) router.push('/onboarding');
    } catch (error) { setStatusBanner(error instanceof Error ? error.message : 'Login belum berhasil.'); }
  };
  const handleGoogleSignInClick = async () => {
    try {
      const user = await signInWithGooglePopup(); setAuthUser(user); setActiveRole(user.isSuperAdmin ? 'admin' : 'user'); authDialogRef.current?.close();
      if (!user.onboardingCompleted && !user.isSuperAdmin) router.push('/onboarding');
    } catch (error) { setStatusBanner(error instanceof Error ? error.message : 'Login Google belum berhasil.'); }
  };

  const handleRequestSignOutClick = () => {
    if (!canLeaveYouTubeStudio()) return;
    logoutConfirmDialogRef.current?.showModal();
  };

  const handleConfirmSignOut = async () => {
    logoutConfirmDialogRef.current?.close();
    if (!canLeaveYouTubeStudio()) return;
    try {
      await signOutVeloxaUser(); hydrationEpoch.current++; hasHydratedCloudWorkspaceRef.current = null;
      setAuthUser(null); setActiveRole('user'); setIsWorkspaceLoading(false); authDialogRef.current?.close();
    } catch (error) { setStatusBanner(error instanceof Error ? error.message : 'Keluar akun belum berhasil. Silakan coba lagi.'); }
  };

  const handlePlayDraftVoiceover = (draft: ContentDraft) => {
    if (playingVoiceoverDraftId === draft.id) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setPlayingVoiceoverDraftId(null);
      return;
    }
    setPlayingVoiceoverDraftId(draft.id);
    const res = speakDraftVoiceoverIndonesian(draft, () => {
      setPlayingVoiceoverDraftId(null);
    });
    setStatusBanner(
      `Memutar pembacaan teks Bahasa Indonesia: "${res.scriptText.slice(0, 85)}..."`,
    );
  };


  const handleToggleChannel = (channel: SocialChannelId) => handleOpenOAuthConfigModal(channel);

  const handleGenerateStudioDraft = async (_source: ContentDraft['source'] = 'manual_studio', scheduledSlotWib?: string, resumePrevious=false, carouselPlan?:CarouselPlan) => {
    if (generationAttempt.current || businessSaving) return;
    if(!businessesReady||!resumePrevious&&(!selectedConnectionIds.length||selectedConnectionIds.some(id=>!activeBusiness.connectionIds.includes(id)))){setStatusBanner('Pilih bisnis dan tautkan akun tujuan yang sesuai sebelum membuat konten.');return;}
    if(!resumePrevious&&studioSourceMode==='offerings'&&(!studioOfferingIds.length||studioOfferingIds.some(id=>!brand.offerings.some(item=>item.id===id)))){setStatusBanner('Centang produk milik bisnis aktif sebelum membuat konten.');return;}
    if (scheduledSlotWib) { setStatusBanner('Penjadwalan belum diaktifkan. Buat dan tinjau post tunggal di Studio dahulu.'); return; }
    const attempt = {}; generationAttempt.current = attempt;
    const epoch = hydrationEpoch.current;
    const current = () => generationAttempt.current === attempt && hydrationEpoch.current === epoch;
    let stage: GenerationStage = 'validation';
    let requestStarted=false;let recovering=false;
    setIsCreatingContent(true); setGenerationFeedback({ status: 'running', stage });
    setStudioFilter('all');
    try {
      const expectedProfileFingerprint = await profileFingerprint(brand);
      if (!current()) return;
      stage = 'validation'; setGenerationFeedback({ status: 'running', stage });
      requestStarted=true;
      const result = await createVeloxaContent<{ draft: ContentDraft; engineMode: string; generationQuota?: GenerationQuota; videoMotionQuota?: VideoMotionQuota }>({ workspaceId: brand.workspaceId, businessId:activeBusinessId, sourceMode:studioSourceMode,...(studioSourceMode==='offerings'?{offeringIds:studioOfferingIds,contentIntent:studioContentIntent}:{}), selectedConnectionIds, topic: studioTopic.trim(), expectedProfileFingerprint, format: studioFormat, ...(studioFormat === 'short_video' && (reelsMotionMode === 'hero_ai' || reelsMotionMode === 'full_ai') ? { reelsMotionMode } : {}), ...(studioFormat === 'short_video' && reelsStyle !== 'classic' ? { reelsStyle } : {}), ...(studioFormat === 'short_video' ? { reelsVoice, ...(reelsMusic !== 'auto' ? { reelsMusic } : {}) } : {}), referenceAssetIds: selectedReferenceIds, referenceRoles:Object.fromEntries(selectedReferenceIds.map(id=>[id,referenceRoles[id]||'visual'])), ...(selectedReferenceIds.length || studioFormat==='carousel' ? { referenceInstruction: referenceInstruction.trim() } : {}), ...(carouselPlan ? {carouselPlan} : {}) }, { resumePrevious, onRecover:()=>{recovering=true;if(current())setGenerationFeedback({status:'running',stage,message:'Melanjutkan proses yang sama dari progres terakhir yang tersimpan.'});}, onProgress: progress => { if (current()) { stage = progress.stage; setGenerationFeedback({ status: 'running', stage,...(recovering?{message:'Melanjutkan proses yang sama dari progres terakhir yang tersimpan.'}:{}) }); } } });
      if (!current()) return;
      setDrafts(previous => [result.draft, ...previous.filter(item=>item.id!==result.draft.id)].slice(0, 50)); if(!resumePrevious&&!carouselPlan)setStudioTopic(''); setGenerationQuota(result.generationQuota || null); if (result.videoMotionQuota) setVideoMotionQuota(result.videoMotionQuota);
      setGenerationFeedback({ status: 'success', stage: 'saving', message: resumePrevious?'Hasil percobaan sebelumnya berhasil diambil. Topik baru Anda tetap tersedia; belum ada konten diterbitkan.':'Draf berhasil dibuat. Tinjau hasilnya pada koleksi konten di bawah. Belum ada konten diterbitkan.' });
      setStatusBanner(`Draf dan media final siap ditinjau. ${result.engineMode === 'openai_live' ? 'Caption disusun dengan AI.' : 'Caption memakai template lokal; AI belum tersedia.'} Belum ada konten diterbitkan.`);
    } catch (error) {
      if (current()) setGenerationFeedback({ status: 'error', stage: error instanceof ContentGenerationError && error.stage ? error.stage : stage, message: error instanceof Error ? error.message : 'Konten belum dapat dibuat. Silakan coba lagi.', requestId: error instanceof ContentGenerationError ? error.requestId : undefined, uncertain: error instanceof ContentGenerationError ? error.uncertain : requestStarted });
    } finally { if (generationAttempt.current === attempt) { if (!current()) setGenerationFeedback(null); generationAttempt.current = null; setIsCreatingContent(false); } }
  };
  const handlePublishDraftNow = async (draftId: string) => {
    const targetDraft = drafts.find(draft => draft.id === draftId);
    if (!publishingDraftId && targetDraft) {
      const existingIds = (targetDraft.publishTargets || [])
        .map(target => target.connectionId || (target.accountId ? socialConnectionId(target.channel, target.accountId) : ''))
        .filter(Boolean);
      setPublishReviewConnectionIds(existingIds);
      setPublishReviewDraftId(draftId);
    }
  };
  const confirmPublishDraftNow = async (draftId: string, selectedIds?: string[]) => {
    const draft = drafts.find(item => item.id === draftId);
    if (!draft || publishingDraftId) return;
    const publishEpoch=hydrationEpoch.current;
    setPublishReviewDraftId(null);
    setPublishingDraftId(draftId); setStatusBanner('Mengirim konten ke Meta. Jangan menutup halaman selama proses berlangsung…');
    try {
      setGenerationFeedback(null);
      for(let batch=0;batch<50;batch++){
        if(hydrationEpoch.current!==publishEpoch)return;
        const result = await veloxaApi<{ draft: ContentDraft; receipts: { channel:string; handle?:string; accountName?:string; status:string; error?:string }[]; quotaUsed?:number; publicationQuota?:PublicationQuota; hasMore?:boolean; pendingAccounts?:number }>('/api/veloxa/publish',{method:'POST',body:JSON.stringify({workspaceId:brand.workspaceId,draftId,...(batch===0&&draft.status!=='publish_queued'&&selectedIds?.length?{selectedConnectionIds:selectedIds}:{})})});
        if(hydrationEpoch.current!==publishEpoch)return;
        setDrafts(previous=>previous.map(item=>item.id===draftId?result.draft:item));
        if(result.quotaUsed!==undefined)setPostsUsedThisMonth(result.quotaUsed);
        if(result.publicationQuota)setPublicationQuota(result.publicationQuota);
        if(result.hasMore){setStatusBanner(`Publikasi diproses: ${result.receipts.length} akun diperiksa · ${result.pendingAccounts} akun menunggu. Jangan menutup halaman…`);continue;}
        setStatusBanner(result.receipts.map(receipt=>`${receipt.channel} ${receipt.channel==='facebook'?receipt.accountName||receipt.handle||'':receipt.handle||receipt.accountName||''}: ${receipt.status==='published'?'berhasil diterbitkan':receipt.error||'belum berhasil'}`).join(' · '));break;
      }
    } catch (error) { if(hydrationEpoch.current!==publishEpoch)return;setStatusBanner(error instanceof Error ? error.message : 'Publikasi belum dapat dipastikan. Periksa akun Meta sebelum mencoba ulang.'); }
    finally { setPublishingDraftId(null); }
  };

  const handleSaveBusinessEvent=async(name:string,date:string,highlight:string,connectionIds:string[])=>{
    if(!businessesReady||!name.trim()||name.trim().length>120||highlight.length>500||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||!connectionIds.length||connectionIds.some(id=>!activeBusiness.connectionIds.includes(id)))throw new Error('Periksa nama, tanggal, dan akun rencana event.');
    const epoch=hydrationEpoch.current;setBusinessSaving(true);
    try{const result=await veloxaApi<{ok:true;event:EventCampaign}>('/api/veloxa/events',{method:'POST',body:JSON.stringify({workspaceId:workspaceBrand.workspaceId,businessId:activeBusinessId,name:name.trim(),eventDateIso:date,ticketOrPromoHighlight:highlight.trim(),connectionIds:[...new Set(connectionIds)]})});if(epoch!==hydrationEpoch.current)throw new Error('Bisnis telah berubah.');setEventCampaigns(previous=>[result.event,...previous.filter(item=>item.id!==result.event.id)]);}finally{setBusinessSaving(false);}
  };

  const handleDesignMetaAdsWithAi=(draft?:ContentDraft)=>{if(draft&&draftBusiness(draft)!==activeBusinessId){setStatusBanner('Pilih bisnis asal konten sebelum merancang iklan.');return;}setAdsSourceDraft(draft);setActiveTab('meta_ads');};
  const handleSaveBusinessAdPlan=async(plan:MetaAdCampaignPlan)=>{
    if(!businessesReady||plan.businessId!==activeBusinessId||!plan.destinationAccounts?.length||plan.destinationAccounts.some(target=>!activeBusiness.connectionIds.includes(target.connectionId)))throw new Error('Rancangan dan akun tujuan tidak sesuai bisnis aktif.');
    const epoch=hydrationEpoch.current;setBusinessSaving(true);
    try{const result=await veloxaApi<{ok:true;plan:MetaAdCampaignPlan}>('/api/veloxa/meta-ads/plans',{method:'POST',body:JSON.stringify({workspaceId:workspaceBrand.workspaceId,businessId:activeBusinessId,plan})});if(epoch!==hydrationEpoch.current)throw new Error('Bisnis telah berubah.');setMetaAdCampaigns(previous=>[result.plan,...previous.filter(item=>item.id!==result.plan.id)]);}finally{setBusinessSaving(false);}
  };

  const handleOpenDraftMedia = (draft: ContentDraft) => {
    if (draft.format === 'short_video' && draft.renderedVideo) {
      window.open(draft.renderedVideo.url, '_blank', 'noopener,noreferrer');
      setStatusBanner('Video MP4 final dibuka. Gunakan kontrol video untuk memutar atau menyimpan.');
    } else if (draft.renderedMedia) {
      window.open(draft.renderedMedia.url, '_blank', 'noopener,noreferrer');
      setStatusBanner('Gambar JPEG final dibuka. Gunakan menu simpan gambar pada perangkat Anda.');
    } else {
      downloadDraftPosterSvg(draft, brand);
      setStatusBanner('Template SVG draf lama dibuka untuk diunduh. Buat ulang melalui Studio untuk menyiapkan JPEG publikasi.');
    }
  };

  const businessDrafts=drafts.filter(draft=>draftBusiness(draft)===activeBusinessId);
  const businessAdPlans=metaAdCampaigns.filter(plan=>(plan.businessId||PRIMARY_BUSINESS)===activeBusinessId);
  const studioDrafts = businessDrafts.filter(draft => studioFilter === 'all' || (studioFilter === 'published' ? draft.status === 'published' : studioFilter === 'attention' ? ['publish_failed', 'partially_published', 'needs_attention'].includes(draft.status) : !['published', 'publish_failed', 'partially_published', 'needs_attention'].includes(draft.status)));
  const t = workspaceTranslator(locale, workspaceCatalog);
  const workspaceLanguage = VELOXA_LOCALES.find(item => item.code === locale)!;

  const isUserWorkspaceView = Boolean(
    authUser && !(authUser.isSuperAdmin && activeRole === 'admin'),
  );

  return (
    <WorkspaceLanguage locale={locale}>
    <div
      lang={isUserWorkspaceView ? locale : undefined}
      dir={isUserWorkspaceView ? workspaceLanguage.dir : undefined}
      className={`min-h-dvh text-neutral-900 ${
        isUserWorkspaceView ? `pb-[max(6rem,calc(4.5rem+env(safe-area-inset-bottom,0px)))] lg:pb-0 ${workspaceStyles.frame}` : !authUser ? 'bg-[#fbf7f2]' : ''
      }`}
    >
      {authUser && isWorkspaceLoading && <div className="fixed inset-0 z-[100] grid place-items-center bg-white" role="status" aria-live="polite"><div className="text-center"><div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-pink-100 border-t-[#D85A88]" /><p className="font-medium text-neutral-800">{t('Menyiapkan workspace Anda…')}</p></div></div>}
      {!authUser && (
        <header className="sticky top-0 z-30 border-b border-[#eab1d026] bg-[#180f1c]/95 backdrop-blur">
          <VeloxaPublicHeader locale={locale} onLocale={handleSelectLocale} />
        </header>
      )}

      <main className="w-full">
        <div>
          {!authUser ? (
            /* ======================================================================
               KONDISI 1 (BELUM LOGIN): ULTRA-LUXURY GLOBAL MULTI-LANGUAGE LANDING PAGE
               ====================================================================== */
            <VeloxaPublicLanding locale={locale} />
          ) : authUser.isSuperAdmin && activeRole === 'admin' ? (
            <VeloxaSuperAdmin onWorkspace={() => setActiveRole('user')} onSignOut={handleRequestSignOutClick} />
          ) : (
            /* ======================================================================
               ROLE 2: LUXURY EXECUTIVE USER WORKSPACE DASHBOARD
               (FULL-HEIGHT SOLID PINK LEFT SIDEBAR FROM TOP TO BOTTOM + RIGHT HEADER)
               ====================================================================== */
            <VeloxaWorkspaceShell
              activeTab={activeTab} brandName={brand.businessName} planName={currentPlan.name}
              email={authUser.email}
              used={postsUsedThisMonth} quota={publicationQuota ? publicationQuota.limit : currentPlan.monthlyPostQuota} locale={locale}
              onNavigate={navigateWorkspace} onCreate={openSocialStudio}
              onConnections={() => handleOpenOAuthConfigModal(activeConnections.some(item => item.channel === 'facebook' && item.connected) ? 'facebook' : 'instagram')}
              onBilling={() => setBillingOpen(true)}
              onAccount={() => authDialogRef.current?.showModal()} onSignOut={handleRequestSignOutClick}
              onSync={() => void handleForceCloudSync()} onLocale={handleSelectLocale}
              isSuperAdmin={authUser.isSuperAdmin} onAdmin={() => { if (canLeaveYouTubeStudio()) setActiveRole('admin'); }}
              status={statusBanner === 'Profil bisnis sudah tersimpan. Selamat datang di Veloxa!' && activeTab !== 'overview' ? undefined : statusBanner || undefined}
              onDismissStatus={() => setStatusBanner('')}
            >
              <VeloxaBusinessSwitcher businesses={businesses} activeId={activeBusinessId} accounts={connections} locked={businessLocked} ready={businessesReady} error={businessError} managing={managingBusiness} onManaging={setManagingBusiness} onSelect={selectBusiness} onCreate={createNewBusiness} onAssign={connectionIds=>saveBusinessChanges({connectionIds})} onReload={reloadBusinesses}/>
              {/* ====================================================================
                 TAB 1: EXECUTIVE ANALYTICS OVERVIEW, CHARTS & 4-CHANNEL COMMAND HUB
                 ==================================================================== */}
              {activeTab === 'overview' && (
                <VeloxaWorkspaceOverview
                  brand={brand}
                  postsUsed={postsUsedThisMonth}
                  quota={publicationQuota ? publicationQuota.limit : currentPlan.monthlyPostQuota}
                  dailyPublicationQuota={publicationQuota && publicationQuota.dailyLimit !== null ? { used: publicationQuota.dailyUsed, limit: publicationQuota.dailyLimit } : undefined}
                  connections={activeConnections}
                  connectionsVerified={connectionsVerified && businessesReady}
                  drafts={businessDrafts}
                  onEditProfile={() => navigateWorkspace('brand_vault')}
                  onStudio={openSocialStudio}
                  onMetaAds={() => navigateWorkspace('meta_ads')}
                  onCreateContent={openStudioWithFormat}
                  onConnections={() => handleOpenOAuthConfigModal(activeConnections.some(item => item.channel === 'facebook' && item.connected) ? 'facebook' : 'instagram')}
                  firstPost={{
                    historyReady: contentHistoryReady,
                    canAssignAccount: connections.some(account => isPublishingAccount(account) &&
                      !businesses.some(business => business.connectionIds.includes(account.connectionId!))),
                    disabled: businessLocked,
                    onConnect: () => {
                      setStartAddingSocialAccount(true);
                      handleOpenOAuthConfigModal('instagram');
                    },
                    onAssign: () => setManagingBusiness(true),
                    onCollection: () => {
                      if (!openSocialStudio()) return;
                      setStudioFilter('all');
                      focusStudioCollection.current = true;
                    },
                    onReview: handlePublishDraftNow,
                  }}
                />
              )}

              {/* ====================================================================
                 TAB 2: BRAND BRAIN & DUAL ASSET VAULT (REFERENSI GAYA vs FOTO ASLI)
                 ==================================================================== */}
              {activeTab === 'brand_vault' && (
                <VeloxaBrandWorkspace key={brand.workspaceId+':'+activeBusinessId} onDirtyChange={setProfileDirty} onBusyChange={setProfileBusy} brand={brand} accounts={activeConnections} accountsReady={connectionsVerified&&businessesReady} assets={vaultAssets} onSave={handleSaveBrandProfile} onUpload={handleUploadBrandPhoto} onMetadata={handleAssetMetadata} onAssetState={handleAssetState} onReload={handleReloadBrandPhotos}
                  onFirstDraft={contentHistoryReady && !businessDrafts.length && connectionsVerified && businessesReady && activeConnections.some(isPublishingAccount)
                    ? () => openStudioWithFormat('single_post') : undefined}
                />
              )}

              {/* ====================================================================
                 TAB 3: CONTENT STUDIO
                 ==================================================================== */}
              {activeTab === 'studio' && (
                <div className="min-w-0 space-y-6">
                  <VeloxaStudioModePicker value={studioMode} onChange={changeStudioMode} busy={youtubeBusy || isCreatingContent || businessSaving || Boolean(publishingDraftId)} />
                  {studioMode === 'commercial' ? (
                    <CinematicAdStudio key={JSON.stringify([authUser.uid,brand.workspaceId,activeBusinessId])}
                      uid={authUser.uid} brand={brand} businessId={activeBusinessId} assets={vaultAssets}
                      ready={businessesReady && !isWorkspaceLoading} onBusyChange={setYoutubeBusy} onDirtyChange={setYoutubeDirty} />
                  ) : studioMode === 'cinematic' ? (
                    <CinematicStudio key={JSON.stringify([authUser.uid,brand.workspaceId,activeBusinessId])}
                      uid={authUser.uid} workspaceId={brand.workspaceId} businessId={activeBusinessId}
                      businessName={brand.businessName} ready={businessesReady && !isWorkspaceLoading}
                      onBusyChange={setYoutubeBusy} onDirtyChange={setYoutubeDirty} />
                  ) : studioMode === 'youtube' ? (
                    <VeloxaYouTubeStudio
                      key={`youtube-upload:${authUser.uid}:${brand.workspaceId}:${activeBusinessId}`}
                      workspaceId={brand.workspaceId}
                      businessId={activeBusinessId}
                      businessName={brand.businessName}
                      ready={businessesReady && !isWorkspaceLoading}
                      onBusyChange={setYoutubeBusy}
                      onDirtyChange={setYoutubeDirty}
                      onManageConnection={() => handleOpenOAuthConfigModal('youtube_shorts')}
                      reviewStatus={uploadReturn?.workspaceId === brand.workspaceId && uploadReturn.businessId === activeBusinessId ? uploadReturn.status : null}
                    />
                  ) : <>
                  <VeloxaStudioComposer key={`${brand.workspaceId}:${activeBusinessId}`} brand={brand} onAssistantBusyChange={setBusinessSaving} onDirtyChange={setStudioPlanDirty} onResume={()=>void handleGenerateStudioDraft('manual_studio',undefined,true)} sourceMode={studioSourceMode} onSourceMode={setStudioSourceMode} offerings={brand.offerings} offeringIds={studioOfferingIds} onOfferings={setStudioOfferingIds} contentIntent={studioContentIntent} onIntent={setStudioContentIntent} accounts={activeConnections} accountsVerified={connectionsVerified&&businessesReady} selectedConnectionIds={selectedConnectionIds} onAccounts={setSelectedConnectionIds} brandName={brand.businessName} format={studioFormat} reelsStyle={reelsStyle} onReelsStyle={setReelsStyle} reelsMusic={reelsMusic} onReelsMusic={setReelsMusic} reelsMotionMode={reelsMotionMode} onReelsMotionMode={setReelsMotionMode} reelsVoice={reelsVoice} preferredReelsVoice={preferredReelsVoice} onReelsVoice={setReelsVoice} videoMotionQuota={videoMotionQuota} topic={studioTopic} assetIds={selectedReferenceIds} referenceRoles={referenceRoles} onRole={(id,role)=>setReferenceRoles(previous=>({...previous,[id]:role}))} referenceInstruction={referenceInstruction} assets={vaultAssets} creating={isCreatingContent} feedback={generationFeedback} quota={generationQuota} onFormat={setStudioFormat} onTopic={setStudioTopic} onAssets={setSelectedReferenceIds} onInstruction={setReferenceInstruction} onManageAssets={() => setActiveTab('brand_vault')} onCreate={plan => void handleGenerateStudioDraft('manual_studio',undefined,false,plan)} />

                  <StudioDraftCollection
                    brand={brand}
                    businessDraftsCount={businessDrafts.length}
                    studioDrafts={studioDrafts}
                    studioFilter={studioFilter}
                    onFilterChange={setStudioFilter}
                    studioCollectionHeading={studioCollectionHeading}
                    channelMeta={CHANNEL_META}
                    publishingDraftId={publishingDraftId}
                    playingVoiceoverDraftId={playingVoiceoverDraftId}
                    onPublish={draftId => void handlePublishDraftNow(draftId)}
                    onOpenMedia={handleOpenDraftMedia}
                    onPlayVoiceover={handlePlayDraftVoiceover}
                    onDesignAds={handleDesignMetaAdsWithAi}
                    t={t}
                  />
                  </>}
                </div>
              )}

              {/* ====================================================================
                 TAB 4: AGENT KONTEN OTONOM & KAMPANYE EVENT (USER BEBAS ATUR FREKUENSI)
                 ==================================================================== */}
              {activeTab === 'autonomy' && <VeloxaBusinessSchedule key={activeBusinessId} events={eventCampaigns.filter(event=>(event.businessId||PRIMARY_BUSINESS)===activeBusinessId)} onCreateEvent={handleSaveBusinessEvent} business={{...activeBusiness,brand}} accounts={activeConnections} assets={vaultAssets} drafts={businessDrafts} ready={businessesReady&&connectionsVerified} onBusyChange={setProfileBusy} onDirtyChange={setProfileDirty}/>}

              {/* ====================================================================
                 TAB 5: AI AGENT MARKETING · META ADS ARCHITECT & AUTO-OPTIMIZER
                 ==================================================================== */}
              {activeTab === 'meta_ads' && <VeloxaBusinessAds key={activeBusinessId+':'+(adsSourceDraft?.id||'new')} business={{...activeBusiness,brand}} accounts={activeConnections} source={adsSourceDraft} drafts={drafts.filter(item=>draftBusiness(item)===activeBusinessId)} onBusyChange={setBusinessSaving} onDirtyChange={setAdsDirty} plans={businessAdPlans} ready={businessesReady&&connectionsVerified} onSave={handleSaveBusinessAdPlan}/>}
            </VeloxaWorkspaceShell>
          )}

        </div>

        {authUser && activeRole === 'user' && (
          <nav
            aria-label={t('Navigasi utama')}
            data-testid="mobile-workspace-bottom-nav"
            className={`${workspaceStyles.mobileNav} veloxa-native-bottom-nav fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 gap-1 border-t pt-1.5 backdrop-blur lg:hidden`}
          >
            {WORKSPACE_NAVIGATION.map(({ id, short, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                data-testid={`mobile-nav-tab-${id}`}
                aria-current={activeTab === id ? 'page' : undefined}
                aria-label={t(label)}
                onClick={() => navigateWorkspace(id)}
                className="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[11px] font-semibold leading-tight"
              >
                <span className={workspaceStyles.mobileNavIcon}><Icon aria-hidden="true" size={19} strokeWidth={1.75}/></span>
                <span className="truncate">{t(short)}</span>
              </button>
            ))}
          </nav>
        )}
      </main>

      {/* ========================================================================
         STAGE 1 MODAL: NEW BUSINESS ONBOARDING WIZARD (<dialog> modern-web-guidance)
         ======================================================================== */}
      <dialog
        ref={onboardingDialogRef}
        aria-labelledby="onboarding-dialog-title"
        data-testid="onboarding-dialog"
        className="w-full max-w-lg rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
          <div>
            <span className="rounded-full border border-pink-200 bg-pink-50/70 px-2.5 py-0.5 text-xs font-semibold text-[#a92e5d]">
              Tahap 1 · Onboarding Workspace Pelanggan Baru
            </span>
            <h2 id="onboarding-dialog-title" className="mt-1 text-lg font-semibold text-neutral-900">
              Daftarkan Brand / Bisnis Baru ke Veloxa AI
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onboardingDialogRef.current?.close()}
            className="rounded-xl border border-neutral-200 px-2.5 py-1 text-sm font-medium text-neutral-600 hover:text-neutral-900"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleCompleteNewBusinessOnboarding} className="mt-4 space-y-3 text-sm">
          <div>
            <label htmlFor="onboard-biz-name" className="font-medium text-neutral-700">
              Nama Bisnis / Brand / Event
            </label>
            <input
              id="onboard-biz-name"
              data-testid="onboard-biz-name-input"
              type="text"
              required
              placeholder="Contoh: Kopi Roastery Braga / Surabaya Marathon"
              value={onboardBusinessName}
              onChange={(e) => setOnboardBusinessName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 font-semibold text-neutral-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="onboard-category" className="font-medium text-neutral-700">
                Kategori Industri
              </label>
              <VeloxaSelect
                id="onboard-category"
                value={onboardCategory}
                onValueChange={(e) => setOnboardCategory(e as BusinessCategory)}
                className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 font-medium text-neutral-900"
              >
                <option value="cafe_fnb">Cafe, Resto & F&B</option>
                <option value="running_event">Event Lari / Konser / EO</option>
                <option value="clinic_beauty">Klinik Kecantikan & Kesehatan</option>
                <option value="fashion_retail">Fashion & Retail Lokal</option>
                <option value="custom">Bisnis Kustom Lainnya</option>
              </VeloxaSelect>
            </div>
            <div>
              <label htmlFor="onboard-city" className="font-medium text-neutral-700">
                Kota Target Utama
              </label>
              <input
                id="onboard-city"
                data-testid="onboard-city-input"
                type="text"
                required
                value={onboardCity}
                onChange={(e) => setOnboardCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 font-semibold text-neutral-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="onboard-offering" className="font-medium text-neutral-700">
              Produk / Menu / Tiket Event Unggulan
            </label>
            <input
              id="onboard-offering"
              data-testid="onboard-offering-input"
              type="text"
              placeholder="Contoh: Es Kopi Susu Gula Aren Rp22.000"
              value={onboardOfferingTitle}
              onChange={(e) => setOnboardOfferingTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-neutral-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="onboard-email" className="font-medium text-neutral-700">
                Email Pemilik (Tenant)
              </label>
              <input
                id="onboard-email"
                type="email"
                value={onboardOwnerEmail}
                onChange={(e) => setOnboardOwnerEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-neutral-900"
              />
            </div>
            <div>
              <label htmlFor="onboard-plan" className="font-medium text-neutral-700">
                Paket Langganan Awal
              </label>
              <VeloxaSelect
                id="onboard-plan"
                value={onboardPlanId}
                onValueChange={(e) => setOnboardPlanId(e as SubscriptionPlanId)}
                className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 font-medium text-neutral-900"
              >
                <option value="starter_500k">Starter (Rp500rb/bln)</option>
                <option value="growth_1000k">Growth (Rp1jt/bln)</option>
                <option value="pro_1500k">Pro (Rp1,5jt/bln)</option>
              </VeloxaSelect>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => onboardingDialogRef.current?.close()}
              className="rounded-xl border border-neutral-200 bg-white px-4 py-2.5 font-medium text-neutral-700"
            >
              Batal
            </button>
            <button
              type="submit"
              data-testid="submit-onboarding-btn"
              className="rounded-xl bg-[#bd416e] px-5 py-2.5 font-semibold text-white shadow-2xs hover:bg-[#a92e5d]"
            >
              Buat Workspace & Aktifkan Brand Brain
            </button>
          </div>
        </form>
      </dialog>

      {/* ========================================================================
         STAGE 3 MODAL: WIZARD KONEKSI 4 SOSIAL MEDIA & OAUTH 2.0 RESMI (<dialog>)
         ======================================================================== */}
      <dialog
        ref={oauthDialogRef}
        aria-labelledby="oauth-dialog-title"
        data-testid="oauth-config-dialog"
        onClose={() => { setReviewOAuthAccounts(false); setStartAddingSocialAccount(false); setYouTubeCallbackStatus(null); }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            oauthDialogRef.current?.close();
          }
        }}
        className="m-auto w-full max-w-xl rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50/80 px-2.5 py-0.5 text-xs font-semibold text-[#a92e5d]">
              {t("Akun sosial")}
            </span>
            <h2 id="oauth-dialog-title" className="mt-1.5 text-lg font-semibold text-neutral-900">
              {t("Akun sosial workspace")}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => oauthDialogRef.current?.close()}
            className="rounded-xl border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-sm font-medium text-neutral-600 hover:border-pink-200 hover:text-[#a92e5d]"
          >
            {t("Tutup")} ✕
          </button>
        </div>

        <p className="mt-4 text-base text-neutral-600">{t("Kelola koneksi workspace di sini. Setelah menambah akun, tautkan ke bisnis yang sesuai melalui Kelola bisnis.")}</p>

        {authUser && <VeloxaMetaConnections key={brand.workspaceId} accountBusinessLabels={Object.fromEntries(connections.filter(account=>account.connectionId).map(account=>[account.connectionId!,businesses.find(item=>item.connectionIds.includes(account.connectionId!))?.brand.businessName||'Belum ditautkan ke bisnis']))} workspaceId={brand.workspaceId} initialChannel={editingChannel} reviewAccounts={reviewOAuthAccounts} startAdding={startAddingSocialAccount} onOpenBusinessAssignment={() => { oauthDialogRef.current?.close(); setManagingBusiness(true); }} onConnections={verified => {
          setConnectionsVerified(true);
          setConnections(withConnectionPlaceholders(verified,INITIAL_CHANNEL_CONNECTIONS));
        }} />}
        {authUser && <>
          {youTubeCallbackStatus?.workspaceId === brand.workspaceId && youTubeCallbackStatus.businessId === null && <p role="status" className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900" data-testid="youtube-return-business-warning">Bisnis saat memberi izin Google belum dapat dipulihkan. Pilih bisnis yang sama melalui pemilih bisnis sebelum meninjau atau menyimpan channel YouTube.</p>}
          {businessesReady ? <VeloxaYouTubeConnectionPanel
            key={`youtube:${brand.workspaceId}:${activeBusinessId}`}
            workspaceId={brand.workspaceId}
            businessId={activeBusinessId}
            businessName={brand.businessName}
            reviewStatus={youTubeCallbackStatus?.workspaceId === brand.workspaceId && (youTubeCallbackStatus.businessId === null || youTubeCallbackStatus.businessId === activeBusinessId) ? youTubeCallbackStatus.status : null}
          /> : <p role="status" className="mt-6 rounded-lg bg-neutral-50 p-4 text-base text-neutral-600" data-testid="youtube-business-not-ready">Daftar bisnis belum siap. Muat ulang daftar bisnis sebelum mengelola koneksi YouTube.</p>}
        </>}
      </dialog>

      {authUser && <VeloxaBillingDialog
        key={authUser.uid + ':' + workspaceBrand.workspaceId}
        workspaceId={workspaceBrand.workspaceId}
        open={billingOpen}
        onClose={() => setBillingOpen(false)}
        onPlan={data => {
          setActivePlanId(data.workspace.planId);
          setPostsUsedThisMonth(data.publication.used);
          setPublicationQuota(data.publication);
          setGenerationQuota(data.generation);
        }}
      />}

      {/* ========================================================================
         STAGE 5A MODAL: FIREBASE AUTHENTICATION (GOOGLE & EMAIL/PASSWORD LOGIN)
         ======================================================================== */}
      <dialog
        ref={authDialogRef}
        aria-labelledby="auth-dialog-title"
        data-testid="firebase-auth-dialog"
        className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
          <div>
            <span className="rounded-full border border-pink-200 bg-pink-50/70 px-2.5 py-0.5 text-xs font-semibold text-[#a92e5d]">
              Profil akun
            </span>
            <h2 id="auth-dialog-title" className="mt-1 text-lg font-semibold text-neutral-900">
              {authUser ? 'Akun Anda' : 'Masuk ke Veloxa'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => authDialogRef.current?.close()}
            className="rounded-xl border border-neutral-200 px-2.5 py-1 text-sm font-medium text-neutral-600"
          >
            Tutup
          </button>
        </div>

        <div className="mt-5 space-y-5">{authUser ? <><div className="space-y-1"><p className="text-lg font-semibold">{authUser.displayName || brand.businessName}</p><p className="break-words text-base text-neutral-500">{authUser.email}</p></div><dl className="space-y-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4"><div><dt className="text-sm text-neutral-500">Workspace</dt><dd className="mt-1 break-words text-base font-medium">{brand.businessName}</dd></div><div><dt className="text-sm text-neutral-500">Paket saat ini</dt><dd className="mt-1 text-base font-medium">{currentPlan.name}</dd></div></dl><div className="flex flex-wrap gap-3"><button type="button" onClick={() => { authDialogRef.current?.close(); navigateWorkspace('brand_vault'); }} className="veloxa-button-secondary">Edit profil bisnis</button><button type="button" onClick={() => { authDialogRef.current?.close(); setBillingOpen(true); }} className="veloxa-button-secondary">Lihat paket</button><button type="button" onClick={() => { authDialogRef.current?.close(); handleRequestSignOutClick(); }} className="veloxa-button-secondary">Keluar akun</button></div></> : <><p className="text-base text-neutral-500">Masuk untuk melanjutkan ke workspace Anda.</p><button type="button" data-testid="google-signin-btn" onClick={() => void handleGoogleSignInClick()} className="veloxa-button-secondary w-full">Lanjutkan dengan Google</button><form onSubmit={event => void handleEmailSignInSubmit(event)} className="space-y-4"><label className="block text-sm font-medium" htmlFor="auth-email-input">Email<input id="auth-email-input" data-testid="auth-email-input" type="email" required value={authEmailInput} onChange={event => setAuthEmailInput(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 p-3 text-base"/></label><label className="block text-sm font-medium" htmlFor="auth-password-input">Password<input id="auth-password-input" data-testid="auth-password-input" type="password" required minLength={6} value={authPasswordInput} onChange={event => setAuthPasswordInput(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 p-3 text-base"/></label><button type="submit" data-testid="email-signin-submit-btn" className="veloxa-button-primary w-full">Masuk</button></form></>}</div>
      </dialog>

      {(() => {
        const reviewedDraft = drafts.find(draft => draft.id === publishReviewDraftId) || null;
        const reviewedBusiness = reviewedDraft
          ? businesses.find(item => item.id === (reviewedDraft.businessId || PRIMARY_BUSINESS)) || activeBusiness
          : activeBusiness;
        const reviewedAccounts = reviewedDraft ? businessAccounts(reviewedBusiness, connections) : [];
        return (
          <PublishReviewDialog
            draft={reviewedDraft}
            brandName={reviewedBusiness.brand.businessName || brand.businessName}
            accounts={reviewedAccounts}
            selectedConnectionIds={publishReviewConnectionIds}
            onChangeSelected={setPublishReviewConnectionIds}
            onCancel={() => setPublishReviewDraftId(null)}
            onConfirm={selectedIds => {
              if (publishReviewDraftId) void confirmPublishDraftNow(publishReviewDraftId, selectedIds);
            }}
          />
        );
      })()}

      {/* ========================================================================
         MODAL 5: LOGOUT CONFIRMATION DIALOG (modern-web-guidance: dialog)
         Native <dialog> without redundant role="dialog"/aria-modal, autoFocus on safe Cancel action
         ======================================================================== */}
      <dialog
        ref={logoutConfirmDialogRef}
        data-testid="logout-confirm-dialog"
        aria-labelledby="logout-confirm-title"
        aria-describedby="logout-confirm-desc"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            logoutConfirmDialogRef.current?.close();
          }
        }}
        className="max-w-md border border-neutral-200 bg-white p-0 text-neutral-900 shadow-xl"
      >
        <div className="p-5 sm:p-6">
          <header className="flex items-center justify-between gap-4">
            <h2 id="logout-confirm-title" className="text-xl font-semibold leading-tight">{t('Keluar dari akun?')}</h2>
            <button
              type="button"
              aria-label={t('Tutup')}
              onClick={() => logoutConfirmDialogRef.current?.close()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div id="logout-confirm-desc" className="mt-3 space-y-1 text-base leading-relaxed">
            {authUser?.email && <p className="font-medium [overflow-wrap:anywhere]"><bdi>{authUser.email}</bdi></p>}
            <p className="text-neutral-600">{t('Anda dapat masuk kembali kapan saja.')}</p>
          </div>
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-neutral-100 bg-neutral-50 px-5 py-4 sm:px-6">
          <button type="button" autoFocus onClick={() => logoutConfirmDialogRef.current?.close()} className="veloxa-button-secondary">{t('Batal')}</button>
          <button type="button" onClick={() => void handleConfirmSignOut()} className="veloxa-button-primary">{t('Keluar akun')}</button>
        </footer>
      </dialog>
    </div>
    </WorkspaceLanguage>
  );
}
