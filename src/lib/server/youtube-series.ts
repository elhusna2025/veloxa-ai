import { createHash, randomBytes } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library';
import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from './firebase';
import { attachOAuthBrowserState, clearOAuthBrowserState, verifyOAuthBrowserState } from './oauth-browser-state';
import { YOUTUBE_CALLBACK_PATH, youtubeConfig } from './youtube-config';
import { decryptYouTubeTokens, encryptYouTubeTokens } from './youtube-crypto';
import { requireYouTubeUploadBusiness } from './youtube-upload-auth';
import { seriesPlan, seriesProvider, SeriesError, type Plan } from './youtube-series-provider';

const jobs = () => adminDb().collection('_youtube_series');
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const scope = 'https://www.googleapis.com/auth/youtube.force-ssl';
const none = FieldValue.delete();
const statePattern = /^series_[\w-]{36}$/;
const identity = (p:Plan,id:string) => ({workspaceId:p.workspaceId,businessId:'primary',authorizationId:'series-'+id});
const bucket = () => getStorage(adminAuth().app).bucket(adminAuth().app.options.projectId + '-youtube-series');
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const failure = () => new NextResponse('Koneksi sementara gagal. Periksa akun pemilik, izin, dan channel tujuan. Tidak ada video yang dikirim.',{status:403,headers});

export function approvedSeries(id:string, data:unknown, expected=process.env.YOUTUBE_SERIES_PLAN_SHA256) {
  const plan = seriesPlan.parse(data);
  if (!/^[\w-]{43}$/.test(id) || hash(JSON.stringify([id,plan])) !== expected) throw new SeriesError('plan_not_approved');
  return plan;
}

async function owner(p:Plan) {
  const db=adminDb(), ref=db.collection('workspaces').doc(p.workspaceId);
  await db.runTransaction(async tx=>{
    await requireYouTubeUploadBusiness(tx,ref,p.ownerUid,'primary');
    // A project-wide Google revocation must not disconnect an existing integration.
    for (const name of ['private_youtube_connections','private_youtube_upload_grants']) {
      if (!(await tx.get(ref.collection(name).limit(1))).empty) throw new SeriesError('existing_connection');
    }
  });
  const user=await adminAuth().getUser(p.ownerUid);
  if (user.disabled || !user.email) throw new SeriesError('invalid_owner');
  return user.email.toLowerCase();
}

// App Hosting forwards to an internal Cloud Run origin. As for the regular YouTube flow,
// only match the route here. OAuth uses the configured HTTPS redirect, never proxy headers.
export function seriesRoute(url:URL, path:string) {
  return url.pathname===path || url.pathname===path+'/';
}

export async function startSeries(request: Request) {
  try {
    const url=new URL(request.url), id=url.searchParams.get('id') || '', config=youtubeConfig();
    if (!config || !/^[\w-]{43}$/.test(id) || !seriesRoute(url,'/api/veloxa/youtube/series') || url.searchParams.getAll('id').length!==1) return failure();
    const ref=jobs().doc(id), snap=await ref.get(), p=approvedSeries(id,snap.data());
    if (snap.get('status')!=='awaiting_consent' || Date.now()>=p.due) return failure();
    await owner(p);
    const state='series_'+randomBytes(27).toString('base64url'), secret=randomBytes(32).toString('base64url');
    const verifier=randomBytes(48).toString('base64url');
    const client=new OAuth2Client(config.clientId,config.clientSecret,config.redirectUri);
    const link=client.generateAuthUrl({
      scope:['openid','email',scope], access_type:'offline', prompt:'select_account consent',
      include_granted_scopes:false,state,code_challenge_method:CodeChallengeMethod.S256,
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),
    });
    await ref.update({consent:{digest:hash(state),secret:hash(secret),verifier,until:Date.now()+600000,binding:config.configBinding}},
      {lastUpdateTime:snap.updateTime!});
    return attachOAuthBrowserState(NextResponse.redirect(link,{status:303,headers}),link,'youtube',secret);
  } catch { return failure(); }
}

async function revoke(token:string) {
  const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token}),
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if (!r.ok && !(r.status===400 && (await r.json()).error==='invalid_token')) throw new SeriesError('revocation_pending');
}

export async function finishSeries(request: Request) {
  const url=new URL(request.url), state=url.searchParams.get('state') || '';
  if (!statePattern.test(state)) return failure();
  const clear=(res:NextResponse)=>clearOAuthBrowserState(res,'youtube',state);
  let verifiedToken='';
  try {
    const config=youtubeConfig(), code=url.searchParams.get('code');
    if (!config || !seriesRoute(url,YOUTUBE_CALLBACK_PATH) || !code || url.searchParams.has('error') ||
        url.searchParams.getAll('state').length!==1 || url.searchParams.getAll('code').length!==1) return clear(failure());
    const [snap]=(await jobs().where('consent.digest','==',hash(state)).limit(1).get()).docs;
    if (!snap || snap.get('status')!=='awaiting_consent') return clear(failure());
    const c=snap.get('consent'),p=approvedSeries(snap.id,snap.data());
    verifyOAuthBrowserState(request,'youtube',c.secret);
    if (Date.now()>=Math.min(c.until,p.due) || c.binding!==config.configBinding) return clear(failure());
    const receipt=await snap.ref.update({consent:none},{lastUpdateTime:snap.updateTime});
    const client=new OAuth2Client(config.clientId,config.clientSecret,config.redirectUri);
    const {tokens}=await client.getToken({code,codeVerifier:c.verifier});
    if (!tokens.id_token || !tokens.access_token || !tokens.refresh_token || !tokens.scope?.split(' ').includes(scope)) throw new Error();
    const payload=(await client.verifyIdToken({idToken:tokens.id_token,audience:config.clientId})).getPayload();
    if (!payload?.email_verified || payload.email?.toLowerCase()!==await owner(p)) throw new Error();
    verifiedToken=tokens.refresh_token;
    // A crash during the read-only preflight must leave a revocation job, never a publication job.
    const held=await snap.ref.update({
      encrypted:encryptYouTubeTokens({accessToken:tokens.access_token,refreshToken:tokens.refresh_token},identity(p,snap.id),config.encryptionKey),
      binding:config.configBinding,authorizedAt:Date.now(),status:'cleanup',reason:'preflight_failed',nextRunAt:Date.now()+180000,
    },{lastUpdateTime:receipt.writeTime});
    verifiedToken='';
    await seriesProvider(tokens.access_token).check(p,p.entries[0]);
    // Check the exact private objects using the runtime service account before arming the job.
    await Promise.all(p.entries.flatMap(e=>Object.entries(e.hashes).map(async ([ext,digest])=>{
      const [meta]=await bucket().file(snap.id+'/'+e.n+'.'+ext).getMetadata();
      if (meta.metadata?.sha256!==digest) throw new Error();
    })));
    if (Date.now()>=p.due) throw new Error();
    await snap.ref.update({status:'armed',reason:none,nextRunAt:p.due},{lastUpdateTime:held.writeTime});
    return clear(new NextResponse('Koneksi sementara aktif. Antrean Shorts sudah terjadwal di server Veloxa. Tab ini boleh ditutup.',{headers}));
  } catch {
    if (verifiedToken) await revoke(verifiedToken).catch(()=>console.error('Series consent cleanup failed'));
    return clear(failure());
  }
}

async function asset(id:string,entry:Plan['entries'][number],ext:'mp4'|'jpg'|'srt') {
  const [data]=await bucket().file(id+'/'+entry.n+'.'+ext).download();
  if(hash(data)!==entry.hashes[ext]) throw new SeriesError('asset_changed');
  return data;
}

type Job = FirebaseFirestore.DocumentData;
export function nextStep(job:Job,p:Plan,now:number) {
  if (job.nextRunAt>now) return 'wait';
  if (job.status==='cleanup') return 'cleanup';
  if (now>=p.expires) return 'expired';
  if (job.status!=='armed' || now<p.due) return 'wait';
  if (!Number.isInteger(job.index) || !p.entries[job.index] || job.index!==job.results.length) return 'invalid_progress';
  if (job.sending && !job.videoId) return 'uncertain_upload';
  return job.videoId ? 'verify':'upload';
}

export async function tickYouTubeSeries() {
  const config=youtubeConfig();
  if (!config || !process.env.YOUTUBE_SERIES_PLAN_SHA256) return {processed:0};
  const [snap]=(await jobs().where('nextRunAt','<=',Date.now()).limit(1).get()).docs;
  if (!snap) return {processed:0};
  const job=snap.data(), ref=snap.ref, p=seriesPlan.parse(job), step=nextStep(job,p,Date.now());
  if (step==='wait') return {processed:0};
  // Conditional writes fence concurrent ticks. A lost response can never trigger a second insert.
  let version=snap.updateTime;
  const patch=async (data:Job)=>{
    version=(await ref.update(data,{lastUpdateTime:version})).writeTime;
    Object.assign(job,data);
  };
  await patch({nextRunAt:Date.now()+360000});
  const grant=job.encrypted ? decryptYouTubeTokens(job.encrypted,identity(p,ref.id),config.encryptionKey):null;
  async function close(reason:string) {
    await patch({status:'cleanup',reason,nextRunAt:Date.now()+60000,consent:none});
    if (grant) await revoke(grant.refreshToken);
    await patch({status:reason==='complete'?'complete':'stopped',encrypted:none,binding:none,nextRunAt:none,
      closedAt:Date.now(),revoked:!!grant});
    // GCS lifecycle also deletes these objects after two days if immediate removal is unavailable.
    await Promise.allSettled(p.entries.flatMap(e=>Object.keys(e.hashes).map(ext=>
      bucket().file(ref.id+'/'+e.n+'.'+ext).delete({ignoreNotFound:true}))));
    return {processed:1};
  }
  if (step==='cleanup') return close(job.reason);
  if (step!=='upload' && step!=='verify') return close(step);
  if (!grant || config.configBinding!==job.binding) return close('binding_changed');
  const e=p.entries[job.index];
  try {
    approvedSeries(ref.id,job);
    await owner(p);
    const client=new OAuth2Client(config.clientId,config.clientSecret,config.redirectUri);
    client.setCredentials({refresh_token:grant.refreshToken});
    const {token}=await client.getAccessToken();
    if (!token) throw new SeriesError('token_unavailable');
    const api=seriesProvider(token);
    const listed=await api.check(p,e,job.videoId);
    if (step==='upload') {
      const bytes=await asset(ref.id,e,'mp4');
      if(Date.now()>=p.expires) throw new SeriesError('expired');
      await patch({sending:true});
      const videoId=await api.upload(e,bytes);
      await patch({videoId,sending:false,insertedAt:Date.now(),nextRunAt:Date.now()+15000});
      return {processed:1};
    }
    if (!await api.verify(p,e,job.videoId)) {
      if (Date.now()-job.insertedAt>1800000) throw new SeriesError('processing_timeout');
      await patch({nextRunAt:Date.now()+30000});
      return {processed:1};
    }
    let thumbnail=job.thumbnail;
    if (!thumbnail) {
      const [srt,jpg]=await Promise.all([asset(ref.id,e,'srt'),asset(ref.id,e,'jpg')]);
      thumbnail=await api.extras(p,job.videoId,srt,jpg,listed);
      await patch({thumbnail,extrasAt:Date.now()});
    }
    if (!listed && !await api.check(p,e,job.videoId)) {
      if(Date.now()-job.extrasAt>600000) throw new SeriesError('playlist_pending');
      await patch({nextRunAt:Date.now()+30000});
      return {processed:1};
    }
    const results=[...job.results,{n:e.n,videoId:job.videoId,thumbnail,verifiedAt:Date.now()}];
    const done=results.length===p.entries.length;
    await patch({index:results.length,results,videoId:none,thumbnail:none,extrasAt:none,insertedAt:none,
      nextRunAt:Date.now(),...(done?{status:'cleanup',reason:'complete'}:{})});
    if (done) return close('complete');
    return {processed:1};
  } catch(err) {
    if (job.status==='cleanup') throw err;
    return close(err instanceof SeriesError ? err.message : job.sending ? 'uncertain_upload':'needs_review');
  }
}
