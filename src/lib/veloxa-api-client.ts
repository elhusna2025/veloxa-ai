import { carouselPlanProposalSchema, type CarouselPlanProposal } from './carousel-plan';
import {readBlendStream,type BlendRequest,type BlendProposal,type BlendStage} from './reference-blend';
import {readAdPlanningStream,type AdPlanningStage,type AdPlanningSuggestion} from './ad-planning';
import { ContentGenerationError, readGenerationStream, type GenerationProgress } from './content-generation';
import {jsonFingerprint} from './profile-fingerprint';
import {recoverGeneration,type OperationState} from './generation-recovery';
import { readBrandAnalysisStream, type AnalysisStage, type BrandAnalysis } from './brand-analysis';
import { detectVeloxaRuntimePlatform, openExternalVeloxaUrl, resolveVeloxaApiUrl } from './veloxa-mobile-bridge';
import { getFirebaseAuthInstance } from './veloxa-auth';

/** Only send Firebase credentials to our own API, never to arbitrary URLs. */
export async function signedVeloxaFetch(path: string, init: RequestInit = {}, feedback?: { onProgress: (progress: GenerationProgress) => void }): Promise<Response> {
  const resolvedUrl = resolveVeloxaApiUrl(path);
  const auth = getFirebaseAuthInstance();
  if (!auth) throw new Error('Firebase belum dikonfigurasi.');
  await auth.authStateReady();
  if (!auth.currentUser || auth.currentUser.isAnonymous) throw new Error('Silakan masuk ke akun Anda.');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${await auth.currentUser.getIdToken()}`);
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json');
  if (feedback) headers.set('Accept', 'application/x-ndjson');
  return fetch(resolvedUrl, { ...init, headers, cache: 'no-store' });
}

export async function veloxaApi<T>(path: string, init: RequestInit = {}, feedback?: { onProgress: (progress: GenerationProgress) => void }): Promise<T> {
  const response = await signedVeloxaFetch(path, init, feedback);
  if (response.ok && feedback && response.headers.get('Content-Type')?.includes('application/x-ndjson')) return readGenerationStream<T>(response, feedback.onProgress);
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('API Veloxa belum aktif pada domain ini. Periksa deployment server.');
  const data = await response.json();
  if (!response.ok) { const message = data.error || 'Permintaan belum berhasil. Silakan coba lagi.'; if (feedback) throw new ContentGenerationError(message); throw new Error(message); }
  return data as T;
}

/** Resume only the matching request, or an explicitly requested earlier operation. */
export async function createVeloxaContent<T>(body:{workspaceId:string;businessId:string;[key:string]:unknown},feedback:{onProgress:(value:GenerationProgress)=>void;onRecover:()=>void;resumePrevious?:boolean}):Promise<T>{
 const auth=getFirebaseAuthInstance();if(!auth)throw new ContentGenerationError('Firebase belum dikonfigurasi.');await auth.authStateReady();if(!auth.currentUser)throw new ContentGenerationError('Silakan masuk.');
 const key=`veloxa:generation:${auth.currentUser.uid}:${body.workspaceId}:${body.businessId}`;const fingerprint=await jsonFingerprint(body);let previous:{id:string;fingerprint:string}|undefined;
 try{const value=JSON.parse(sessionStorage.getItem(key)||'null');if(value&&/^[a-f0-9-]{36}$/.test(value.id)&&/^[a-f0-9]{64}$/.test(value.fingerprint))previous=value;}catch{/* Optional storage. */}
 if(previous&&previous.fingerprint!==fingerprint&&!feedback.resumePrevious)throw new ContentGenerationError('Ada proses sebelumnya dengan topik, format, atau referensi berbeda. Tekan Periksa proses sebelumnya terlebih dahulu; permintaan baru ini belum dijalankan.',undefined,previous.id,true);
 if(feedback.resumePrevious&&!previous)throw new ContentGenerationError('Tidak ada proses sebelumnya yang menunggu. Anda dapat membuat draf baru.');
 const operationId=previous?.id||crypto.randomUUID();const expected=previous?.fingerprint||fingerprint;
 const read=async()=>{const response=await signedVeloxaFetch(`/api/veloxa/generation?workspaceId=${encodeURIComponent(body.workspaceId)}&businessId=${encodeURIComponent(body.businessId)}&operationId=${operationId}&inputFingerprint=${expected}`,{signal:AbortSignal.timeout(15000)});const value=await response.json().catch(()=>({}));if([400,401,403,409].includes(response.status))throw new ContentGenerationError(value.error||'Akses proses ditolak.',undefined,operationId,false);if(!response.ok)throw new ContentGenerationError('Status proses belum tersedia. Pemeriksaan akan dicoba kembali untuk percobaan yang sama.',undefined,operationId,true);return value as OperationState<T>;};
 const readAndContinue = async () => {
  const value = await read();
  if (value.state !== 'running' || !(value as { resume?: boolean }).resume) return value;
  const response = await signedVeloxaFetch('/api/veloxa/generation', {
   method: 'POST', headers: { Accept: 'application/x-ndjson' },
   body: JSON.stringify({ workspaceId: body.workspaceId, businessId: body.businessId, operationId, inputFingerprint: expected }),
  });
  if (response.ok && response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
   try { return { state: 'complete' as const, result: await readGenerationStream<T>(response, feedback.onProgress) }; }
   catch (error) { if (error instanceof ContentGenerationError && !error.uncertain) throw error; }
  } else if ([400, 401, 403, 409].includes(response.status)) {
   const data = await response.json().catch(() => ({}));
   throw new ContentGenerationError(data.error || 'Akses pemulihan proses ditolak.', undefined, operationId, false);
  }
  return { state: 'running' as const, stage: value.stage };
 };
 const clear=()=>{try{const stored=JSON.parse(sessionStorage.getItem(key)||'null');if(stored?.id===operationId)sessionStorage.removeItem(key);}catch{/* Optional storage. */}};
 try{
  if(!previous){try{sessionStorage.setItem(key,JSON.stringify({id:operationId,fingerprint}));}catch{/* Optional storage. */}let response:Response|undefined;try{response=await signedVeloxaFetch('/api/veloxa/content',{method:'POST',body:JSON.stringify({...body,operationId})},feedback);}catch{/* Inspect the same operation; never send a replacement POST. */}
   if(response?.ok&&response.headers.get('Content-Type')?.includes('application/x-ndjson')){try{const result=await readGenerationStream<T>(response,feedback.onProgress);clear();return result;}catch(error){if(!(error instanceof ContentGenerationError)||!error.uncertain)throw error;}}
   else if(response){const data=await response.json().catch(()=>({}));if(!response.ok)throw new ContentGenerationError(data.error||'Konten belum dapat dibuat.',undefined,operationId,false);}
  }
  feedback.onRecover();const result=await recoverGeneration(operationId,readAndContinue,feedback.onProgress,{timeout:30*60000});clear();return result;
 }catch(error){if(error instanceof ContentGenerationError){if(!error.uncertain)clear();throw error;}throw new ContentGenerationError('Pemeriksaan hasil terputus. Identitas percobaan tetap disimpan; gunakan Periksa proses sebelumnya.',undefined,operationId,true);}
}

export async function analyzeVeloxaBrand(body:unknown,onProgress:(stage:AnalysisStage)=>void):Promise<BrandAnalysis>{
 const response=await signedVeloxaFetch('/api/veloxa/brand/analyze',{method:'POST',headers:{Accept:'application/x-ndjson'},body:JSON.stringify(body)});
 if(response.ok&&response.headers.get('Content-Type')?.includes('application/x-ndjson'))return readBrandAnalysisStream(response,onProgress);
 const data=await response.json().catch(()=>({}));throw new Error(data.error||'Analisis profil belum tersedia.');
}

export async function requestAdPlanning(body:unknown,onProgress:(stage:AdPlanningStage)=>void):Promise<AdPlanningSuggestion>{const response=await signedVeloxaFetch('/api/veloxa/meta-ads/plan',{method:'POST',headers:{Accept:'application/x-ndjson'},body:JSON.stringify(body)});if(response.ok&&response.headers.get('Content-Type')?.includes('application/x-ndjson'))return readAdPlanningStream(response,onProgress);const result=await response.json().catch(()=>({}));throw new Error(result.error||'Usulan iklan belum tersedia.');}

export async function requestReferenceBlend(body:BlendRequest,onProgress:(stage:BlendStage)=>void):Promise<BlendProposal>{const response=await signedVeloxaFetch('/api/veloxa/references/blend',{method:'POST',headers:{Accept:'application/x-ndjson'},body:JSON.stringify(body)});if(response.ok&&response.headers.get('Content-Type')?.includes('application/x-ndjson'))return readBlendStream(response,onProgress);const data=await response.json().catch(()=>({}));throw new Error(data.error||'Bantuan referensi belum tersedia.');}

export async function requestCarouselPlan(body: BlendRequest, onProgress: (stage: BlendStage) => void): Promise<CarouselPlanProposal> {
 const response = await signedVeloxaFetch('/api/veloxa/references/blend?mode=carousel-plan', {
  method: 'POST', headers: { Accept: 'application/x-ndjson' }, body: JSON.stringify(body),
 });
 if (response.ok && response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
  return readBlendStream(response, onProgress, carouselPlanProposalSchema);
 }
 const data = await response.json().catch(() => ({}));
 throw new Error(data.error || 'Bantuan rencana carousel belum tersedia.');
}

export async function startMobileAwareOAuth(
  ticketPayload: Record<string, unknown>,
  webStart: () => Promise<string>,
): Promise<void> {
  if (detectVeloxaRuntimePlatform() === 'web') {
    const url = await webStart();
    window.location.assign(url);
    return;
  }
  const { launchUrl } = await veloxaApi<{ launchUrl: string }>('/api/veloxa/mobile/oauth-ticket', {
    method: 'POST',
    body: JSON.stringify(ticketPayload),
  });
  await openExternalVeloxaUrl(launchUrl);
}

/** Private vault previews keep credentials in headers, never image URLs. */
export async function veloxaApiBlob(path:string, init:RequestInit = {}):Promise<Blob> {
  const response=await signedVeloxaFetch(path,init);
  if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'Foto belum dapat dimuat.');}
  if(!response.headers.get('Content-Type')?.startsWith('image/'))throw new Error('Pratinjau foto tidak valid.');
  return response.blob();
}
