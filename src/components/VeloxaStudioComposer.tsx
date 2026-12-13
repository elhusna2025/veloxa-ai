'use client';
import { useWorkspaceCopy } from '@/lib/veloxa-workspace-copy';
import { workspaceCatalog } from '@/lib/workspace-catalog';
import styles from './VeloxaWorkspace.module.css';
import {CarouselPlanAssistant} from './CarouselPlanAssistant';
import {carouselPlanSchema, validateCarouselPlan, type CarouselPlan} from '@/lib/carousel-plan';
import {ReferenceBlendAssistant} from './ReferenceBlendAssistant';
import { ReelsStylePicker } from './ReelsStylePicker';
import type { ReelsStyle, ReelsMusic } from '@/lib/reels-style';
import {REELS_SPEC} from '@/lib/reels-spec';
import type {BrandProfile} from '@/lib/veloxa-types';
import {VeloxaSelect} from '@/components/VeloxaSelect';
import {assetKindLabel} from '@/lib/asset-kind';
import {OfferingContentPicker} from './OfferingContentPicker';
import type {ContentIntent,ContentSourceMode} from '@/lib/content-source';
import type {BrandOfferingItem} from '@/lib/veloxa-types';
import { SocialAccountPicker } from '@/components/SocialAccountPicker';
import type { ChannelConnectionState } from '@/lib/veloxa-types';
import { connectionKey } from '@/lib/social-account-identity';
import { resolveSelectedAccountBrandName } from '@/lib/account-brand-name';
import { estimateStudioCost, formatCostIdr, formatCostUsd, reelsMotionClipCount } from '@/lib/content-cost';
import { youtubeVoices, type YouTubeProductionSettings } from '@/lib/youtube-production';
import { AuthenticatedBrandPhoto } from '@/components/AuthenticatedBrandPhoto';
import { useEffect, useState } from 'react';
import { resolveReferenceRoles, type ContentReferenceRole, type ContentReferenceRoles } from '@/lib/content-reference-roles';
import { MAX_CONTENT_REFERENCES } from '@/lib/content-reference-options';
import { GENERATION_LABELS, type GenerationFeedback, type GenerationQuota, type VideoMotionQuota } from '@/lib/content-generation';
import { AlertCircle, CheckCircle2, Image, Layers, Loader2, Play, Sparkles } from 'lucide-react';
import type { BrandVaultAsset, ContentFormat, ReelsMotionMode } from '@/lib/veloxa-types';
interface Props { brand:BrandProfile;onAssistantBusyChange?:(busy:boolean)=>void; onDirtyChange?:(dirty:boolean)=>void; onResume?:()=>void; sourceMode?:ContentSourceMode;onSourceMode?:(mode:ContentSourceMode)=>void;offerings?:BrandOfferingItem[];offeringIds?:string[];onOfferings?:(ids:string[])=>void;contentIntent?:ContentIntent;onIntent?:(intent:ContentIntent)=>void; accounts?:ChannelConnectionState[]; accountsVerified?:boolean; selectedConnectionIds?:string[]; onAccounts?:(ids:string[])=>void; brandName:string; format:ContentFormat; reelsMusic?: ReelsMusic; onReelsMusic?:(music:ReelsMusic)=>void; reelsStyle?: ReelsStyle; onReelsStyle?:(style:ReelsStyle)=>void; reelsMotionMode?:ReelsMotionMode; onReelsMotionMode?:(mode:ReelsMotionMode)=>void; reelsVoice?: 'auto' | YouTubeProductionSettings['voice']; preferredReelsVoice?: YouTubeProductionSettings['voice']; onReelsVoice?: (voice: 'auto' | YouTubeProductionSettings['voice']) => void; videoMotionQuota?:VideoMotionQuota|null; topic:string; assetIds:string[]; referenceInstruction:string; referenceRoles?:ContentReferenceRoles; onRole?:(id:string,role:ContentReferenceRole)=>void; assets:BrandVaultAsset[]; creating:boolean; feedback?:GenerationFeedback|null; quota?:GenerationQuota|null; onFormat:(value:ContentFormat)=>void; onTopic:(value:string)=>void; onAssets:(value:string[])=>void; onInstruction:(value:string)=>void; onManageAssets:()=>void; onCreate:(plan?:CarouselPlan)=>void }
const formats=[{id:'single_post',label:'Post tunggal',note:'1 gambar · 4:5',icon:Image},{id:'carousel',label:'Carousel',note:'5 slide · 4:5',icon:Layers},{id:'short_video',label:'Reels',note:`${REELS_SPEC.minDurationSeconds}–${REELS_SPEC.maxDurationSeconds} dtk · 9:16`,icon:Play}] as const;
const REELS_VOICE_LABELS: Record<YouTubeProductionSettings['voice'], string> = {
  achird: 'Achird · Bahasa Indonesia HD (Suara YouTube)',
  marin: 'Marin · Hangat & Akrab',
  cedar: 'Cedar · Tenang & Jelas',
  coral: 'Coral · Cerah & Ekspresif',
  sage: 'Sage · Editorial & Rapi',
  verse: 'Verse · Bertenaga & Dinamis',
  ash: 'Ash · Tegas & Berwibawa',
  shimmer: 'Shimmer · Ringan & Lembut',
  echo: 'Echo · Halus & Informatif',
  alloy: 'Alloy · Seimbang & Netral',
  ballad: 'Ballad · Bertutur & Santai',
};
const ORDERED_REELS_VOICES: YouTubeProductionSettings['voice'][] = [
  'achird',
  ...youtubeVoices.filter(voice => voice !== 'achird'),
];
export function VeloxaStudioComposer(props:Props){
 const {t}=useWorkspaceCopy(workspaceCatalog);

 const [elapsed, setElapsed] = useState(0);
 const [assistBusy,setAssistBusy]=useState(false);
 const [pendingPlan,setPendingPlan]=useState(false);
 const [appliedPlan,setAppliedPlan]=useState<{key:string;slides:CarouselPlan}>();
 const carousel=props.format==='carousel';
 const roles=props.referenceRoles||{};
 const planKey=JSON.stringify([props.brand,props.sourceMode,props.offeringIds,props.contentIntent,props.assetIds.map(id=>[id,roles[id],props.assets.find(asset=>asset.id===id)])]);
 const plan=carousel&&appliedPlan?.key===planKey?appliedPlan.slides:undefined;
 const setPlan=(slides?:CarouselPlan)=>setAppliedPlan(slides?{key:planKey,slides}:undefined);
 const assistantBusy=(busy:boolean)=>{setAssistBusy(busy);props.onAssistantBusyChange?.(busy);};
 useEffect(()=>{setAppliedPlan(undefined);},[carousel,planKey]);
 useEffect(()=>{props.onDirtyChange?.(Boolean(plan||pendingPlan));return()=>props.onDirtyChange?.(false);},[plan,pendingPlan,props.onDirtyChange]);
 let planError='';
 if(plan){
  const parsed=carouselPlanSchema.safeParse(plan);
  if(!props.topic.trim())planError='Isi topik sebelum membuat draf dari rencana ini.';
  else if(!parsed.success)planError='Lengkapi judul, isi, dan arahan adegan di setiap slide.';
  else try{validateCarouselPlan(parsed.data,props.assetIds,roles);}catch(error){planError=(error as Error).message;}
 }
 let roleError=props.assetIds.some(id=>!props.referenceRoles?.[id])?'Pilih penggunaan untuk setiap referensi sebelum membuat draf.':'';try{resolveReferenceRoles(props.assetIds,Object.fromEntries(props.assetIds.filter(id=>props.referenceRoles?.[id]).map(id=>[id,props.referenceRoles![id]])));}catch(error){roleError=error instanceof Error?error.message:'Periksa peran referensi.';}
 useEffect(() => { if (!props.creating) return; const started = Date.now(); setElapsed(0); const timer = setInterval(() => setElapsed(Math.floor((Date.now()-started)/1000)), 1000); return () => clearInterval(timer); }, [props.creating]);
 const topicField = <div className="mt-6"><label htmlFor="studio-topic" className="block text-sm font-medium text-neutral-800">{props.format==='carousel'?t("Topik konten"):props.sourceMode==='offerings'?t("Tambahan arahan (opsional)"):t("Topik konten")}</label><textarea id="studio-topic" rows={3} maxLength={1000} value={props.topic} onChange={event=>props.onTopic(event.target.value)} disabled={props.creating} placeholder={props.sourceMode==='offerings'?t("Misalnya: jelaskan manfaatnya untuk pemilik toko, dengan bahasa sederhana."):t("Ceritakan ide, pesan utama, atau penawaran yang ingin Anda bagikan…")} className="mt-2 block w-full resize-y rounded-lg border border-neutral-200 bg-white p-4 text-base leading-relaxed text-neutral-900 placeholder:text-neutral-400"/><p className="mt-2 text-sm text-neutral-500">{props.sourceMode==='offerings'?t("Boleh dikosongkan. Produk yang dicentang menjadi fokus konten."):t("Kosongkan jika ingin memakai ide dari profil bisnis.")}</p></div>;
  const motionMode = props.reelsMotionMode ?? 'standard';
  const motionQuota = props.videoMotionQuota;
  const remainingMotionCredits = motionQuota?.monthlyLimit === null || motionQuota === null || motionQuota === undefined
    ? null
    : Math.max(0, motionQuota.monthlyLimit - motionQuota.used);
  const heroInsufficient = remainingMotionCredits !== null && remainingMotionCredits < 1;
  const fullInsufficient = remainingMotionCredits !== null && remainingMotionCredits < 4;
  const requiredClips = reelsMotionClipCount(motionMode);
  const motionBlocked = props.format === 'short_video' && requiredClips > 0 && remainingMotionCredits !== null && remainingMotionCredits < requiredClips;
  const motionRemainingLabel = motionQuota
    ? motionQuota.monthlyLimit === null
      ? t('Tanpa batas bulan ini')
      : `${Math.max(0, motionQuota.monthlyLimit - motionQuota.used)} ${t('dari')} ${motionQuota.monthlyLimit} ${t('kredit klip tersisa')}`
    : t('Menggunakan AI Vertex Veo');
  const preferredVoice = props.preferredReelsVoice ?? 'achird';
  const selectedVoiceValue = props.reelsVoice ?? 'auto';
  const effectiveVoice = selectedVoiceValue === 'auto' ? preferredVoice : selectedVoiceValue;
  const selectedAccountObjects = (props.accounts || []).filter(account =>
    account.connected && (props.selectedConnectionIds || []).includes(connectionKey(account)),
  );
  const effectiveBrandName = resolveSelectedAccountBrandName(
    props.brandName,
    selectedAccountObjects,
    (props.accounts || []).filter(account => account.connected),
  );
  const standardReelsCost = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'standard', reelsVoice: effectiveVoice });
  const heroReelsCost = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'hero_ai', reelsVoice: effectiveVoice });
  const fullReelsCost = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'full_ai', reelsVoice: effectiveVoice });
  const estimatedCost = estimateStudioCost({
    format: props.format,
    reelsMotionMode: props.format === 'short_video' ? motionMode : 'standard',
    reelsVoice: props.format === 'short_video' ? effectiveVoice : undefined,
  });
  return <section className="veloxa-panel p-4 sm:p-6" aria-label={t("Buat konten baru")}>
  <div className={`${styles.sectionIntro} mb-5 rounded-lg border border-[var(--ws-border)] p-4 sm:p-5`}><p className="text-sm font-medium text-[var(--ws-action,#682943)]">{t("Buat draf baru")}</p><h2 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{t("Ide Anda, jadi konten.")}</h2><p className="mt-2 text-base text-neutral-500">{t("Buat draf untuk {name}. Tinjau hasilnya sebelum terbit.", {name: effectiveBrandName})}</p></div>
  {props.quota&&<p className={`mb-5 rounded-lg border px-4 py-3 text-sm leading-relaxed ${props.quota.mode==='development'?'border-blue-200 bg-blue-50 text-blue-900':'border-neutral-200 bg-neutral-50 text-neutral-600'}`}>{props.quota.mode==='development'?<><strong>{t("Mode pengembangan")}</strong> {t("· Tanpa batas pembuatan draf harian untuk workspace ini.")}</>:<>{t("Batas pembuatan draf:")} <strong>{props.quota.dailyLimit} {t("percobaan per hari")}</strong>{t(". Kuota publikasi dihitung terpisah.")}</>}</p>}
  <div role="group" aria-label={t("Format konten")} className="grid grid-cols-3 gap-2 sm:gap-3">{formats.map(item=><button type="button" key={item.id} disabled={props.creating} aria-pressed={props.format===item.id} onClick={()=>props.onFormat(item.id)} className={`flex min-w-0 flex-col items-start gap-2 rounded-lg border p-3 text-start sm:flex-row sm:items-center sm:gap-3 sm:p-4 ${props.format===item.id?'border-[#ad6685] bg-[var(--ws-soft,#faeff4)] text-[var(--ws-action,#682943)]':'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400'}`}><item.icon size={21} strokeWidth={1.6} className="shrink-0"/><span><span className="block text-sm font-medium sm:text-base">{t(item.label)}</span><span className="mt-1 hidden text-sm text-neutral-500 sm:block">{item.id==="short_video"?`${REELS_SPEC.minDurationSeconds}–${REELS_SPEC.maxDurationSeconds} ${t("detik")} · 9:16`:t(item.note)}</span></span></button>)}</div>
  {props.format === 'short_video' && (
    <div className="mt-4 space-y-4 rounded-lg border border-neutral-200 bg-neutral-50/70 p-3 sm:p-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-neutral-900">{t('Gerak visual Reels')}</span>
          <span className="text-xs font-medium text-[var(--ws-action,#682943)]">{motionRemainingLabel}</span>
        </div>
        <div role="group" aria-label={t('Gerak visual Reels')} className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            data-testid="reels-motion-standard"
            disabled={props.creating}
            aria-pressed={motionMode === 'standard'}
            onClick={() => props.onReelsMotionMode?.('standard')}
            className={`min-h-11 rounded-lg border p-3 text-left ${motionMode === 'standard' ? 'border-[#ad6685] bg-[var(--ws-soft,#faeff4)] text-[var(--ws-action,#682943)]' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'}`}
          >
            <span className="block text-sm font-semibold">{t('Standar Sinematik')}</span>
            <span className="mt-0.5 block text-xs text-neutral-500">{props.reelsStyle && props.reelsStyle !== 'classic' ? t('Animasi 4 adegan · 0 kredit klip') : t('Zoom & geser halus 4 adegan · 0 kredit motion')}</span>
            <span className="mt-1.5 inline-block text-xs font-medium text-neutral-700 tabular-nums">{t('Est.')} {formatCostIdr(standardReelsCost.totalIdr)}</span>
          </button>
          <button
            type="button"
            data-testid="reels-motion-hero-ai"
            disabled={props.creating || (heroInsufficient && motionMode !== 'hero_ai')}
            aria-pressed={motionMode === 'hero_ai'}
            onClick={() => props.onReelsMotionMode?.('hero_ai')}
            className={`min-h-11 rounded-lg border p-3 text-left disabled:cursor-not-allowed disabled:opacity-55 ${motionMode === 'hero_ai' ? 'border-[#ad6685] bg-[var(--ws-soft,#faeff4)] text-[var(--ws-action,#682943)]' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'}`}
          >
            <span className="block text-sm font-semibold">{t('Hero Motion AI (1 adegan)')}</span>
            <span className="mt-0.5 block text-xs text-neutral-500">{t('Adegan 1 video AI · 3 adegan sinematik · 1 kredit')}</span>
            <span className="mt-1.5 inline-block text-xs font-medium text-neutral-700 tabular-nums">{t('Est.')} {formatCostIdr(heroReelsCost.totalIdr)}</span>
          </button>
          <button
            type="button"
            data-testid="reels-motion-full-ai"
            disabled={props.creating || (fullInsufficient && motionMode !== 'full_ai')}
            aria-pressed={motionMode === 'full_ai'}
            onClick={() => props.onReelsMotionMode?.('full_ai')}
            className={`min-h-11 rounded-lg border p-3 text-left disabled:cursor-not-allowed disabled:opacity-55 ${motionMode === 'full_ai' ? 'border-[#ad6685] bg-[var(--ws-soft,#faeff4)] text-[var(--ws-action,#682943)]' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'}`}
          >
            <span className="block text-sm font-semibold">{t('Full Motion AI (4 adegan)')}</span>
            <span className="mt-0.5 block text-xs text-neutral-500">{t('Semua 4 adegan bergerak dengan video AI · 4 kredit')}</span>
            <span className="mt-1.5 inline-block text-xs font-medium text-neutral-700 tabular-nums">{t('Est.')} {formatCostIdr(fullReelsCost.totalIdr)}</span>
          </button>
        </div>
        {motionBlocked && (
          <p role="status" className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            {motionMode === 'full_ai' && !heroInsufficient
              ? t('Sisa kuota Video Motion AI bulan ini belum cukup untuk Full Motion AI (perlu 4 kredit). Pilih Hero Motion AI, Standar Sinematik, atau tingkatkan paket.')
              : t('Kuota Video Motion AI bulan ini sudah habis. Pilih Standar Sinematik atau tingkatkan paket.')}
          </p>
        )}
      </div>

      <ReelsStylePicker music={props.reelsMusic ?? 'auto'} onMusic={music => props.onReelsMusic?.(music)} value={props.reelsStyle ?? 'classic'} disabled={props.creating} onChange={style => props.onReelsStyle?.(style)} />
      <div className="border-t border-neutral-200/80 pt-3">
        <label className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
          <span>
            <span className="block text-sm font-semibold text-neutral-900">{t('Suara narator Reels')}</span>
            <span className="mt-0.5 block text-xs text-neutral-500">{t('Memakai mesin narasi halus YouTube Studio dengan perataan volume otomatis.')}</span>
          </span>
          <VeloxaSelect
            aria-label={t('Suara narator Reels')}
            value={selectedVoiceValue}
            disabled={props.creating}
            onValueChange={voice => props.onReelsVoice?.(voice as 'auto' | YouTubeProductionSettings['voice'])}
            className="min-h-11 rounded-lg border border-neutral-200 bg-white p-3 text-sm"
          >
            <option value="auto">{`Ikuti suara YouTube Studio (${REELS_VOICE_LABELS[preferredVoice]})`}</option>
            {ORDERED_REELS_VOICES.map(voice => (
              <option key={voice} value={voice}>{REELS_VOICE_LABELS[voice]}</option>
            ))}
          </VeloxaSelect>
        </label>
      </div>
    </div>
  )}
 <SocialAccountPicker accounts={props.accounts||[]} selected={props.selectedConnectionIds||[]} onChange={props.onAccounts||(()=>{})} verified={props.accountsVerified} disabled={props.creating}/>
 <OfferingContentPicker mode={props.sourceMode||'manual'} onMode={props.onSourceMode||(()=>{})} offerings={props.offerings||[]} selected={props.offeringIds||[]} onSelected={props.onOfferings||(()=>{})} intent={props.contentIntent||'auto'} onIntent={props.onIntent||(()=>{})} disabled={props.creating} onProfile={props.onManageAssets}/>
 {!carousel&&topicField}
 <div className="mt-6 border-t border-neutral-100 pt-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-semibold">{t("Referensi visual")} <span className="text-sm font-normal text-neutral-500">{t("(opsional)")}</span></h3><p className="mt-1 text-sm leading-relaxed text-neutral-500">{t("Pilih beberapa foto untuk dipadukan. Nomor Ref mengikuti urutan pilihan Anda.")}</p></div><span className="text-sm font-medium text-[var(--ws-action,#682943)]">{t("{count} dipilih", {count:`${props.assetIds.length}/${MAX_CONTENT_REFERENCES}`})}</span></div>
 <div role="group" aria-label={t("Pilih foto referensi")} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{props.assets.filter(item=>/^[a-f0-9-]{36}$/.test(item.id)&&item.mediaType==='photo'&&!item.trashedAt).map(asset=>{const selected=props.assetIds.includes(asset.id);return <label key={asset.id} className={`relative cursor-pointer overflow-hidden rounded-lg border-2 ${selected?'border-[#ad6685] bg-[var(--ws-soft,#faeff4)]':'border-neutral-200 bg-white'} ${props.creating?'opacity-60':''}`}><AuthenticatedBrandPhoto asset={asset} className="aspect-[4/3] w-full"/>{selected&&<span id={`reference-order-${asset.id}`} className="absolute left-3 top-3 rounded bg-[#a92e5d] px-2 py-1 text-xs font-semibold text-white">{t("Ref")} {props.assetIds.indexOf(asset.id)+1}</span>}<input type="checkbox" aria-describedby={selected?`reference-order-${asset.id}`:undefined} aria-label={`Gunakan referensi ${asset.title}`} checked={selected} disabled={props.creating||(!selected&&props.assetIds.length>=MAX_CONTENT_REFERENCES)} onChange={event=>props.onAssets(event.target.checked?[...props.assetIds,asset.id]:props.assetIds.filter(id=>id!==asset.id))} className="absolute right-3 top-3 h-5 w-5 accent-[#bd416e]"/><span className="block break-words p-3 text-sm font-medium">{asset.title}<span className="mt-1 block text-sm font-normal text-neutral-500">{asset.category === "other" ? assetKindLabel(asset) : t(assetKindLabel(asset))}</span></span></label>;})}</div>
 {!props.assets.some(item=>item.mediaType==='photo'&&!item.trashedAt)&&<p className="mt-3 rounded-lg border border-dashed border-neutral-200 p-4 text-sm text-neutral-500">{t("Belum ada foto referensi. Tambahkan foto orang, produk, tampilan aplikasi, atau lokasi ke Foto brand.")}</p>}
 {props.assetIds.length>0&&<div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4"><h4 className="text-sm font-semibold">{t("Tentukan penggunaan referensi")}</h4><p className="mt-1 text-sm leading-relaxed text-neutral-600">{props.format === 'carousel' ? t("Foto membantu membentuk adegan. Screenshot sebagai acuan membantu AI membentuk visual slide yang relevan. Pilih Screenshot aplikasi asli untuk menampilkan file utuh di bingkai perangkat. Maksimal satu logo dan satu screenshot asli.") : t("Foto menjadi acuan adegan AI. Logo dan screenshot dipasang dari file asli pada panel tersendiri agar bentuk dan tulisannya terjaga. Maksimal satu logo dan satu screenshot.")}</p><button type="button" disabled={props.creating} onClick={()=>props.assetIds.forEach(id=>props.onRole?.(id,'visual'))} className="mt-2 text-sm font-medium text-[var(--ws-action,#682943)]">{t("Jadikan semua acuan adegan AI")}</button><div className="mt-3 space-y-3">{props.assetIds.map((id,index)=><label key={id} className="grid items-center gap-2 sm:grid-cols-2"><span className="text-sm">{t("Ref")} {index+1} · {props.assets.find(asset=>asset.id===id)?.title}</span><VeloxaSelect aria-label={`Penggunaan Ref ${index+1}`} value={props.referenceRoles?.[id]||''} disabled={props.creating} onValueChange={event=>props.onRole?.(id,event as ContentReferenceRole)} className="rounded-lg border border-neutral-200 bg-white p-3 text-sm"><option value="" disabled>{t("Pilih penggunaan…")}</option><option value="visual">{t("Foto / acuan adegan AI")}</option><option value="logo">{t("Logo asli")}</option><option value="screenshot">{t("Screenshot aplikasi asli")}</option></VeloxaSelect></label>)}</div>{roleError&&<p role="alert" className="mt-3 text-sm text-red-700">{t(roleError)}</p>}</div>}
 <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-neutral-500">{t("Tanpa foto terpilih, AI membuat visual baru dari profil, produk, topik, dan DNA bisnis aktif.")}</p><button type="button" disabled={props.creating} onClick={props.onManageAssets} className="text-sm font-medium text-[var(--ws-action,#682943)]">{t("Kelola foto di Profil & aset")}</button></div>
 </div>
 {carousel&&topicField}
 <div> {(props.assetIds.length>0||carousel)&&<div className="mt-5"><label htmlFor="studio-reference-instruction" className="block text-sm font-medium">{plan?t("Arahan visual bersama"):carousel?t("Arahan visual (opsional)"):t("Bagaimana referensi ini dipadukan?")}</label><textarea id="studio-reference-instruction" rows={3} maxLength={1000} value={props.referenceInstruction} disabled={props.creating} onChange={event=>props.onInstruction(event.target.value)} placeholder={t("Misalnya: gunakan orang dari Ref 1 untuk mempresentasikan aplikasi dari Ref 2, di ruang meeting dari Ref 3.")} className="mt-2 block w-full resize-y rounded-lg border border-neutral-200 bg-white p-4 text-base font-normal leading-relaxed placeholder:text-neutral-400"/><p className="mt-2 text-sm text-neutral-500">{carousel?(plan?t("Berlaku untuk semua slide. Acuan tiap slide bisa diatur di rencana."):t("Tambahkan suasana, subjek, atau cara memakai referensi bila ada.")):t("Arahan yang sama menjaga kesatuan visual pada seluruh adegan.")}</p>{!carousel&&<ReferenceBlendAssistant brand={props.brand} format={props.format} topic={props.topic} assetIds={props.assetIds} roles={props.referenceRoles||{}} assets={props.assets} instruction={props.referenceInstruction} sourceMode={props.sourceMode||'manual'} offeringIds={props.offeringIds||[]} intent={props.contentIntent||'auto'} disabled={props.creating||!!roleError||(props.sourceMode==='offerings'&&!props.offeringIds?.length)} onBusyChange={value=>{setAssistBusy(value);props.onAssistantBusyChange?.(value);}} onApply={props.onInstruction}/>}</div>}
 </div>
 {carousel&&<CarouselPlanAssistant brand={props.brand} topic={props.topic} instruction={props.referenceInstruction}
  assetIds={props.assetIds} roles={roles} assets={props.assets} sourceMode={props.sourceMode||'manual'} offeringIds={props.offeringIds||[]}
  intent={props.contentIntent||'auto'} contextKey={planKey} plan={plan} disabled={props.creating||!!roleError||(props.sourceMode==='offerings'&&!props.offeringIds?.length)}
  onBusyChange={assistantBusy} onReviewChange={setPendingPlan} onEdit={setPlan} onApply={proposal=>{
   props.onTopic(proposal.topic);
   props.onInstruction(proposal.visualDirection);
   setPlan(proposal.slides);
  }}/>}
 {planError&&<p role="alert" className="mt-3 text-sm text-red-700">{t(planError)}</p>}
 {props.feedback&&<div role={props.feedback.status==='error'?'alert':'status'} aria-live={props.feedback.status==='error'?'assertive':'polite'} aria-atomic="true" className={`mt-6 flex items-start gap-3 rounded-lg border p-4 ${props.feedback.status==='error'?'border-red-200 bg-red-50 text-red-900':props.feedback.status==='success'?'border-emerald-200 bg-emerald-50 text-emerald-900':'border-[#e8c3d0] bg-[var(--ws-soft,#faeff4)] text-neutral-800'}`}>
 {props.feedback.status==='running'?<Loader2 size={22} aria-hidden="true" className="mt-0.5 shrink-0 animate-spin motion-reduce:animate-none"/>:props.feedback.status==='error'?<AlertCircle size={22} aria-hidden="true" className="mt-0.5 shrink-0"/>:<CheckCircle2 size={22} aria-hidden="true" className="mt-0.5 shrink-0"/>}
 <div className="min-w-0"><p className="text-base font-semibold">{props.feedback.status==='running'?t(GENERATION_LABELS[props.feedback.stage]):props.feedback.status==='error'?`${t("Belum berhasil")} · ${t(GENERATION_LABELS[props.feedback.stage])}`:t("Draf siap ditinjau")}</p><p className="mt-1 text-sm leading-relaxed">{props.feedback.status==='running'?(t(props.feedback.message||"")||t("Proses sedang berjalan. Anda tidak perlu menekan tombol lagi.")):props.feedback.message}</p>{props.feedback.status==='running'&&<p className="mt-2 text-sm" aria-live="off">{t("Waktu berjalan:")} {Math.floor(elapsed/60)} m {elapsed%60} d{elapsed>=60?t(" · Pembuatan media dapat memerlukan beberapa menit."):''}</p>}{props.feedback.status==='error'&&props.feedback.uncertain&&<p className="mt-2 text-sm font-medium">{t("Hasil belum dapat dipastikan. Muat ulang koleksi konten sebelum membuat draf yang sama lagi.")}</p>}{props.feedback.status==='error'&&props.feedback.requestId&&<p className="mt-2 break-all text-sm">{t("Referensi bantuan:")} {props.feedback.requestId}</p>}{props.feedback.status==='error'&&props.feedback.uncertain&&props.onResume&&<button type="button" disabled={props.creating} onClick={props.onResume} className="veloxa-button-secondary mt-3">{t("Periksa proses sebelumnya")}</button>}</div></div>}
 <div className="mt-6 flex flex-col items-start justify-between gap-4 border-t border-neutral-100 pt-5 sm:flex-row sm:items-center"><div className="max-w-xl space-y-1.5"><p className="text-sm leading-relaxed text-neutral-500">{props.format==='short_video'?(motionMode==='full_ai'?`Reels Full Motion AI (semua 4 adegan video AI) dengan narasi suara YouTube Studio, maksimal ${REELS_SPEC.maxDurationSeconds} detik.`:motionMode==='hero_ai'?`Reels Hero Motion AI (adegan 1 video AI + 3 adegan sinematik), maksimal ${REELS_SPEC.maxDurationSeconds} detik.`:`Reels dengan narasi suara YouTube Studio, maksimal ${REELS_SPEC.maxDurationSeconds} detik. Pembuatan video dapat memerlukan beberapa menit.`):props.format==='carousel'?t("Lima visual dalam satu carousel. Tinjau setiap slide sebelum terbit."):t("Draf berisi visual, caption, dan tagar untuk ditinjau.")}</p><p data-testid="studio-cost-estimate" className="text-xs font-medium text-neutral-700 tabular-nums">{t("Estimasi biaya produksi AI:")} <strong className="text-neutral-900">{formatCostIdr(estimatedCost.totalIdr)}</strong> ({formatCostUsd(estimatedCost.totalUsd)})</p></div><button type="button" aria-busy={props.creating} disabled={props.creating||assistBusy||pendingPlan||!!roleError||!!planError||motionBlocked||!props.accountsVerified||!props.selectedConnectionIds?.length||(props.sourceMode==='offerings'&&!props.offeringIds?.length)} onClick={()=>props.onCreate(plan)} className="veloxa-button-primary w-full shrink-0 sm:w-auto">{props.creating?<Loader2 size={17} className="animate-spin motion-reduce:animate-none" aria-hidden="true"/>:<Sparkles size={17}/>} {props.creating?t("Sedang membuat…"):t("Buat draf")}</button></div>
 </section>}
