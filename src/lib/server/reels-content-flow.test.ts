import test from 'node:test';
import { profileFingerprint } from '../profile-fingerprint';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createSocialContent } from './content';
import { publishSocialContent } from './publishing';
import { ApiError } from './http';
import { MetaRequestError } from './meta-graph';
import { renderReelsVideo } from './reels-renderer';
import { prepareScheduledReelsCopy } from './content-compositor';
import { scheduledReelsCheckpoint, sweepExpiredReelsCheckpoints } from './scheduled-reels-checkpoint';
import { verifyScheduledArtwork } from './scheduled-artwork-review';
import { studioGenerationCheckpoint } from './studio-generation-checkpoint';
import type { publishMetaReel } from './meta-reels';
import { BRAND_PRESETS, generateBrandContentDraft } from '../veloxa-engine';

/** Transactional in-memory Firebase test adapter. No Firebase/Meta network calls occur. */
class Database {
  values = new Map<string, Record<string, any>>();
  tail = Promise.resolve();
  failReceiptWrite = false;
  collection(name: string) { return new Collection(this, name); }
  write(ref: Doc, data: Record<string, any>, merge = true) {
    const result = merge ? structuredClone(this.values.get(ref.path) || {}) : {};
    for (const [key, value] of Object.entries(data)) {
      const keys = key.split('.'); let target = result;
      for (const part of keys.slice(0, -1)) target = target[part] ||= {};
      target[keys.at(-1)!] = structuredClone(value);
    }
    this.values.set(ref.path, result);
  }
  async runTransaction<T>(action: (tx: any) => Promise<T>): Promise<T> {
    const previous = this.tail; let release!: () => void;
    this.tail = new Promise<void>(resolve => { release = resolve; });
    await previous;
    const operations: (() => void)[] = [];
    const tx = { get: (ref: Doc) => ref.get(), getAll: (...refs: Doc[]) => Promise.all(refs.map(ref => ref.get())),
      set: (ref: Doc, data: any, options?: { merge?: boolean }) => operations.push(() => this.write(ref, data, options?.merge)),
      update: (ref: Doc, data: any) => operations.push(() => this.write(ref, data)) };
    try { const result = await action(tx); operations.forEach(operation => operation()); return result; }
    finally { release(); }
  }
}
class Collection {
  constructor(public database: Database, public path: string) {}
  get id() { return this.path.split('/').at(-1)!; }
  doc(id: string) { return new Doc(this.database, `${this.path}/${id}`); }
  async get() {
    const docs = [...this.database.values.keys()].filter(key => key.startsWith(this.path + '/') && !key.slice(this.path.length + 1).includes('/')).map(key => new Doc(this.database, key));
    return { docs: await Promise.all(docs.map(ref => ref.get())) };
  }
}
class Doc {
  constructor(public firestore: Database, public path: string) {}
  get id() { return this.path.split('/').at(-1)!; }
  get parent() { return new Collection(this.firestore, this.path.split('/').slice(0, -1).join('/')); }
  collection(name: string) { return new Collection(this.firestore, `${this.path}/${name}`); }
  async get() { const data = this.firestore.values.get(this.path); return { id: this.id, ref: this, exists: !!data, data: () => data ? structuredClone(data) : undefined }; }
  async create(data: any) { assert.equal(this.firestore.values.has(this.path), false); this.firestore.write(this, data, false); }
  async update(data: any) {
    if (this.firestore.failReceiptWrite && this.path.includes('/publish_jobs/') && data.receipts) throw new Error('simulated database disconnect');
    this.firestore.write(this, data);
  }
}

function fixture() {
  const database = new Database(); const ref = database.collection('workspaces').doc('workspace-a');
  database.values.set(ref.path, { ownerUid: 'customer-a', memberUids: [], subscriptionPlanId: 'free_trial', quotaUsed: 0,
    snapshotJson: JSON.stringify({ brand: { ...BRAND_PRESETS.cafe_fnb, workspaceId: ref.id } }) });
  for (const channel of ['facebook', 'instagram']) database.values.set(`${ref.path}/private_meta_connections/${channel}`, { channel, accountId: channel === 'facebook' ? '100' : '200', pageId: '100', accountName: 'Test account', handle: '@test', ['encryptedToken']: 'test-ciphertext', expiresAt: Date.now() + 60_000 });
  const blobs = new Map<string, Buffer>();
  const storage = { name: 'test-bucket', file: (key: string) => ({ save: async (bytes: Buffer) => { blobs.set(key, bytes); }, download: async () => { const value = blobs.get(key); if (!value) throw new Error('missing media'); return [value]; }, delete: async () => { blobs.delete(key); } }) };
  const authorize = async (_request: Request, workspaceId: unknown) => {
    if (workspaceId !== ref.id) throw new ApiError(403, 'Forbidden workspace');
    return { ref, user: { uid: 'customer-a' }, workspaceId: ref.id, workspace: (await ref.get()).data()! };
  };
  let renderCalls = 0;
  let generateCalls = 0;
  const create = async (options: {
    format?: 'single_post' | 'carousel' | 'short_video';
    source?: 'autonomous_agent';
    verifyArtwork?: NonNullable<Parameters<typeof createSocialContent>[1]>['verifyArtwork'];
    verifyScript?: NonNullable<Parameters<typeof createSocialContent>[1]>['verifyScript'];
    scheduledDraft?: NonNullable<Parameters<typeof createSocialContent>[1]>['scheduledDraft'];
    studioJob?: NonNullable<Parameters<typeof createSocialContent>[1]>['studioJob'];
    studioArtworkRepair?: NonNullable<Parameters<typeof createSocialContent>[1]>['studioArtworkRepair'];
    operationId?: string;
    recoverScheduledReelsArtwork?: NonNullable<Parameters<typeof createSocialContent>[1]>['recoverScheduledReelsArtwork'];
    generateVoice?: NonNullable<Parameters<typeof createSocialContent>[1]>['generateVoice'];
    generateHeroMotion?: NonNullable<Parameters<typeof createSocialContent>[1]>['generateHeroMotion'];
    reelsStyle?: string;
    reelsMusic?: string;
    reelsMotionMode?: 'standard' | 'hero_ai' | 'full_ai';
    selectedConnectionIds?: string[];
    renderVideo?: NonNullable<Parameters<typeof createSocialContent>[1]>['renderVideo'];
    topic?: string;
    sourceAssetId?: string;
    referenceAssetIds?: string[];
    referenceInstruction?: string;
    referenceRoles?:import('../content-reference-roles').ContentReferenceRoles;
    onProgress?: (event: { stage: string }) => void;
    generate?: NonNullable<Parameters<typeof createSocialContent>[1]>['generate'];
    renderImage?: NonNullable<Parameters<typeof createSocialContent>[1]>['renderImage'];
  } = {}) => createSocialContent(new Request('http://localhost/api', { method: 'POST', body: JSON.stringify({ workspaceId: ref.id, operationId: options.operationId, reelsStyle: options.reelsStyle, reelsMusic: options.reelsMusic, referenceRoles:options.referenceRoles, expectedProfileFingerprint: await profileFingerprint(JSON.parse(database.values.get(ref.path)!.snapshotJson).brand), topic: options.topic ?? 'Promo akhir pekan', format: options.format || 'short_video', ...(options.reelsMotionMode ? { reelsMotionMode: options.reelsMotionMode } : {}), ...(options.selectedConnectionIds ? { selectedConnectionIds: options.selectedConnectionIds } : {}), ...(options.sourceAssetId ? { sourceAssetId: options.sourceAssetId } : {}), ...(options.referenceAssetIds ? { referenceAssetIds: options.referenceAssetIds, referenceInstruction: options.referenceInstruction } : {}) }) }), {
    authorize: authorize as never, storage: storage as never, onProgress: options.onProgress, source: options.source,
    verifyArtwork: options.verifyArtwork ?? (async () => {}),
    recoverScheduledReelsArtwork: options.recoverScheduledReelsArtwork,
    verifyScript: options.verifyScript ?? (async () => {}),
    scheduledDraft: options.scheduledDraft,
    studioJob: options.studioJob,
    studioArtworkRepair: options.studioArtworkRepair,
    generateHeroMotion: options.generateHeroMotion,
    generate: async (input, optionsForModel) => {
      generateCalls++;
      if (options.generate) return options.generate(input, optionsForModel);
      const draft = generateBrandContentDraft(input);
      if (input.format === 'carousel') draft.slides = Array.from({ length: 5 }, (_, index) => ({ slideNumber: index + 1, headline: `Headline ${index + 1}`, body: `Body ${index + 1}`, visualDirection: 'Visual direction', badgeText: `${index + 1}/5` }));
      if (input.format === 'short_video') {
        draft.videoScenes = Array.from({ length: 4 }, (_, index) => ({ sceneNumber: index + 1, timeRange: `${index * 5}:00`, visualDirection: `Adegan pelajar ${index + 1}`, voiceover: 'Mulai dari satu topik, kerjakan latihan, lalu pahami kesalahan sebelum mencoba lagi.', textOverlay: `Langkah ${index + 1}` }));
        draft.targetChannels = ['facebook', 'instagram'];
        draft.channelStatuses = draft.channelStatuses.filter(item => item.channel === 'facebook' || item.channel === 'instagram');
      }
      return { draft, engineMode: 'deterministic_local' };
    },
    generateVoice: options.generateVoice || (async script => ({ pcm: Buffer.alloc(20 * 48000), sampleRate: 24000 as const, transcript: script, model: 'gpt-realtime-2.1-mini' as const })),
    renderVideo: options.renderVideo || (async () => ({ mp4: Buffer.from('mock-mp4-output'), poster: await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#ffffff' } }).jpeg().toBuffer(), width: 720 as const, height: 1280 as const, durationSeconds: 25, mimeType: 'video/mp4' as const })),
    renderImage: options.renderImage || (async () => {
      renderCalls++;
      return sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
    }),
  });
  const dependencies = { authorize: authorize as never, database: database as never, storage: storage as never, decrypt: (_value: string, workspaceId: string) => { assert.equal(workspaceId, ref.id); return 'test-token'; } };
  const request = (draftId: string) => new Request('http://localhost/api', { method: 'POST', body: JSON.stringify({ workspaceId: ref.id, draftId }) });
  const count = () => [...database.values.entries()].find(([key]) => key.includes('/publish_usage/'))?.[1].count || 0;
  const generationCount = () => [...database.values.entries()].find(([key]) => key.includes('/generation_usage/'))?.[1].count || 0;
  return { database, ref, blobs, create, dependencies, request, count, generationCount, generateCalls: () => generateCalls, renderCalls: () => renderCalls };
}

test('Studio and Otonom pin the workspace script and voice models and inherit the platform image model', async t => {
  const scriptModel = 'gpt-6.1-sol';
  const imageModel = 'gpt-image-2.5-sunburst';
  const voiceModel = 'gpt-realtime-2.1';
  for (const [key, value] of Object.entries({
    VELOXA_ADMIN_SCRIPT_MODELS: scriptModel,
    VELOXA_ADMIN_IMAGE_MODELS: imageModel,
    VELOXA_ADMIN_VOICE_MODELS: voiceModel,
  })) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    process.env[key] = value;
  }
  const photo = await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#daebe5' } }).jpeg().toBuffer();
  for (const source of [undefined, 'autonomous_agent'] as const) {
    const f = fixture();
    const globalSettings = 'private_admin_settings/global';
    const workspaceSettings = `private_admin_settings/workspace_${f.ref.id}`;
    f.database.values.set(globalSettings, { models: { imageModel, scriptModel: 'gpt-6-luna' } });
    f.database.values.set(workspaceSettings, { models: { scriptModel, voiceModel } });
    const receivedImageModels: Array<string | undefined> = [];
    const { draft } = await f.create({
      source,
      generate: async (input, options) => {
        assert.equal(options?.model, scriptModel);
        f.database.values.delete(globalSettings);
        f.database.values.delete(workspaceSettings);
        const draft = generateBrandContentDraft(input);
        draft.videoScenes = Array.from({ length: 4 }, (_, index) => ({
          sceneNumber: index + 1, timeRange: '00:00–00:05', textOverlay: `Langkah ${index + 1}`,
          voiceover: 'Pelajari langkah ini.', visualDirection: 'Pelajar berlatih.',
        }));
        return { draft, engineMode: 'deterministic_local' };
      },
      renderImage: async (params, options) => {
        assert.equal(params.sceneOnly, true);
        assert.equal(params.scheduledReelsPhotoOnly, true);
        receivedImageModels.push(options?.model);
        return photo;
      },
      verifyArtwork: async () => {},
      generateVoice: async (transcript, options) => {
        assert.equal(options?.model, voiceModel);
        assert.deepEqual(options?.sceneLines, Array(4).fill('Pelajari langkah ini.'));
        return { pcm: Buffer.alloc(960_000), sampleRate: 24000, transcript, model: voiceModel, sceneDurations: [4, 6, 7, 3] };
      },
      renderVideo: async ({ images, motionLayers, sceneWeights }) => {
        assert.deepEqual(sceneWeights, [4, 6, 7, 3]);
        assert.equal(motionLayers?.length, 4);
        const [first] = motionLayers!;
        const [photoMeta, overlayMeta] = await Promise.all([sharp(first.photo).metadata(), sharp(first.overlay).metadata()]);
        assert.deepEqual([photoMeta.width, photoMeta.height], [720, 1280]);
        assert.equal(overlayMeta.hasAlpha, true);
        return { mp4: Buffer.from('test-media'), poster: images[0], width: 720, height: 1280, durationSeconds: 20, mimeType: 'video/mp4' };
      },
    });
    assert.equal(draft.voiceoverModel, voiceModel);
    assert.deepEqual(receivedImageModels, Array(4).fill(imageModel));
  }
});

test('all visual copy is preflighted before any paid image or voice request, including the last slide',async()=>{
 for(const format of ['single_post','carousel','short_video'] as const){
  const f=fixture();let images=0,voices=0;
  await assert.rejects(f.create({format,generate:async input=>{
   const draft=generateBrandContentDraft(input);draft.title='Kenali bisnis Anda';draft.hook='Informasi bisnis yang jelas.';
   const overflow='Informasi penting 123 '.repeat(20);
   if(format==='single_post')draft.hook=overflow;
   if(format==='carousel')draft.slides=Array.from({length:5},(_,index)=>({slideNumber:index+1,headline:`Slide ${index+1}`,body:index===4?overflow:'Informasi bisnis.',visualDirection:'Adegan bisnis',badgeText:`${index+1}/5`}));
   if(format==='short_video')draft.videoScenes=Array.from({length:4},(_,index)=>({sceneNumber:index+1,timeRange:'00:00–00:05',visualDirection:'Adegan bisnis',voiceover:'Informasi bisnis yang jelas.',textOverlay:index===3?overflow:`Langkah ${index+1}`}));
   return {draft,engineMode:'deterministic_local'};
  },renderImage:async()=>{images++;throw new Error('paid image must not start');},generateVoice:async()=>{voices++;throw new Error('paid voice must not start');}}),(error:any)=>error.stage==='compositing'&&error.code==='visual_composition_invalid');
  assert.equal(images,0);assert.equal(voices,0);assert.equal([...f.database.values.keys()].filter(key=>key.includes('/social_drafts/')).length,0);
 }
});

test('visual preflight does not treat detailed captions or Reels voiceover as printed feed body',async()=>{
 for(const format of ['single_post','short_video'] as const){
  const f=fixture();let images=0;
  const{draft}=await f.create({format,generate:async input=>{
   const draft=generateBrandContentDraft(input);draft.title='Kenali bisnis Anda';draft.hook='Informasi bisnis yang jelas.';draft.caption='Penjelasan rinci untuk pembaca. '.repeat(40);
   if(format==='short_video')draft.videoScenes=Array.from({length:4},(_,index)=>({sceneNumber:index+1,timeRange:'00:00–00:05',visualDirection:'Adegan bisnis',voiceover:'Narasi panjang yang tetap berada di audio. '.repeat(8),textOverlay:`Langkah ${index+1}`}));
   return {draft,engineMode:'deterministic_local'};
  },renderImage:async()=>{images++;return sharp({create:{width:10,height:10,channels:3,background:'white'}}).jpeg().toBuffer();}});
  assert.equal(images,format==='short_video'?4:1);assert.ok(draft.caption.includes('Penjelasan rinci untuk pembaca.'));if(format==='short_video')assert.equal(draft.videoScenes?.[3].textOverlay,'Langkah 4');
 }
});

test('every Reels scene receives complete product context and publisher rejects prohibited narration despite forged quality',async()=>{
 const f=fixture();const record=f.database.values.get(f.ref.path)!;const snapshot=JSON.parse(record.snapshotJson);snapshot.brand={...snapshot.brand,businessDescription:'D'.repeat(2000),websiteUrl:'https://business.example.test',offerings:Array.from({length:7},(_,i)=>({id:`p${i}`,title:`Produk ${i}`,highlight:`DETAIL_${i}`,priceLabel:'',category:'service'})),forbiddenWords:['termurah']};record.snapshotJson=JSON.stringify(snapshot);let calls=0;
 const {draft}=await f.create({renderImage:async input=>{calls++;assert.deepEqual(input.businessContext!.offerings,snapshot.brand.offerings);assert.equal(input.businessContext!.description,snapshot.brand.businessDescription);assert.equal(input.businessContext!.websiteUrl,snapshot.brand.websiteUrl);return sharp({create:{width:10,height:10,channels:3,background:'white'}}).jpeg().toBuffer();}});assert.equal(calls,4);
 const stored=f.database.values.get(`${f.ref.path}/social_drafts/${draft.id}`)!;stored.draft.videoScenes[0].voiceover='Solusi termurah';stored.draft.qualityReview.passed=true;
 let sent=0;await assert.rejects(publishSocialContent(f.request(draft.id),{...f.dependencies,reelPublisher:async()=>{sent++;return{externalPostId:'should-not-send'};}}),error=>error instanceof ApiError&&error.code==='content_policy_violation');assert.equal(sent,0);assert.equal(f.count(),0);
});

test('development policy permits Reels after six daily attempts without changing publish usage',async()=>{
 const f=fixture();const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 f.database.values.set(`${f.ref.path}/generation_usage/${day}`,{count:6});f.database.values.set(`platform_configs/generation_${f.ref.id}`,{workspaceId:f.ref.id,mode:'development',enabled:true});
 const bytes=await sharp({create:{width:10,height:10,channels:3,background:'white'}}).jpeg().toBuffer();const result=await f.create({renderImage:async()=>bytes});
 assert.equal(result.draft.videoScenes?.length,4);assert.equal(result.generationQuota.mode,'development');assert.equal(result.generationQuota.dailyLimit,null);assert.equal(f.generationCount(),7);assert.equal(f.count(),0);assert.equal(f.generateCalls(),1);
});

test('Reels sends selected references into all four scene image calls and retains source ids',async()=>{
 for(const count of [2,4,5,6]){
 const f=fixture();const ids=Array.from({length:count},(_,index)=>'123e4567-e89b-42d3-a456-42661417400'+index);const bytes=await sharp({create:{width:80,height:80,channels:3,background:'#abcdef'}}).jpeg().toBuffer();
 for(const id of ids){const storagePath=`workspaces/${f.ref.id}/vault/${id}.jpg`;f.database.values.set(`${f.ref.path}/server_assets/${id}`,{asset:{id,workspaceId:f.ref.id,title:'Reference',mediaType:'photo'},storagePath});f.blobs.set(storagePath,bytes);}
 const seen:any[]=[];const{draft}=await f.create({referenceAssetIds:ids,referenceInstruction:'Presentasi ERP di ruang rapat.',renderImage:async input=>{seen.push(input);return bytes;}});
 assert.equal(seen.length,4);for(const input of seen){assert.equal(input.aspectRatio,'9:16');assert.deepEqual(input.referenceImages,ids.map(()=>bytes));assert.equal(input.referenceInstruction,'Presentasi ERP di ruang rapat.');}
 assert.deepEqual(draft.usedRealAssetIds,ids);assert.ok(draft.renderedVideo?.url);assert.equal(f.generationCount(),1);
 }
});

test('no-reference Reels forwards business description and scene directions to all four images',async()=>{
 const f=fixture();const record=f.database.values.get(f.ref.path)!;const snapshot=JSON.parse(record.snapshotJson);snapshot.brand={...snapshot.brand,businessDescription:'Sistem ERP pengelolaan stok',targetAudience:'Pemilik bisnis'};record.snapshotJson=JSON.stringify(snapshot);
 let seen=0;await f.create({topic:'Stok usaha yang rapi',renderImage:async params=>{seen++;assert.match(params.businessContext!.description,/Sistem ERP pengelolaan stok/);assert.equal(params.businessContext!.topic,'Stok usaha yang rapi');assert.equal(params.businessContext!.audience,'Pemilik bisnis');assert.match(params.visualDirection!,/Adegan pelajar/);return sharp({create:{width:10,height:10,channels:3,background:'white'}}).jpeg().toBuffer();}});assert.equal(seen,4);assert.equal(f.generationCount(),1);
});

test('saved DNA reaches all four Reels scene render calls without changing voice settings',async()=>{
 const f=fixture();const record=f.database.values.get(f.ref.path)!;const snapshot=JSON.parse(record.snapshotJson);snapshot.brand={...snapshot.brand,useBrandPalette:true,primaryColorHex:'#167D8D',accentColorHex:'#FCAB20'};record.snapshotJson=JSON.stringify(snapshot);
 let seen=0;await f.create({renderImage:async params=>{seen++;assert.deepEqual(params.brandPalette,['#167D8D','#FCAB20']);return sharp({create:{width:10,height:10,channels:3,background:'white'}}).jpeg().toBuffer();}});assert.equal(seen,4);assert.equal(f.generationCount(),1);
});

test('scheduled Reels verifies all typeset frames before rendering the video', async () => {
 const f=fixture();
 const scene=await sharp({create:{width:720,height:1280,channels:3,background:'#abcdee'}}).jpeg().toBuffer();
 const verified:string[]=[];
 const {draft}=await f.create({
  source:'autonomous_agent',
  renderImage:async params=>{
   assert.equal(params.scheduledEditorial,true);
   assert.equal(params.sceneOnly,true);
   assert.equal(params.scheduledReelsPhotoOnly,true);
   assert.ok(params.scheduledReelsCopyBounds?.headline);
   assert.equal(params.aspectRatio,'9:16');
   if(params.title!=='Langkah 4')assert.equal(params.cta,'');
   return scene;
  },
  verifyArtwork:async(_,params)=>{verified.push(params.title);},
  renderVideo:async({images})=>{
   assert.equal(verified.length,4);
   for(const image of images){
    const dimensions=await sharp(image).metadata();
    assert.equal(dimensions.width,720);
    assert.equal(dimensions.height,1280);
   }
   return{mp4:Buffer.from('test-video'),poster:scene,width:720,height:1280,durationSeconds:25,mimeType:'video/mp4'};
  },
 });
 assert.equal(draft.videoScenes?.length,4);
});

test('scheduled Reels repairs the rejected frame with exact text and uses that method for the slot retry', async () => {
 const scene = await sharp({create:{width:1080,height:1920,channels:3,background:'#f1eee6'}}).jpeg().toBuffer();
 const opening = 'Promo akhir pekan';
 for (const retry of [false,true]) {
  const f=fixture();
  const repaired: string[]=[];
  const rejected: string[]=[];
  const simplified: string[]=[];
  const approved = new Map<string, Buffer>();
  const {draft}=await f.create({
   source:'autonomous_agent',topic:opening,recoverScheduledReelsArtwork:retry?'photo':undefined,
   renderImage:async params=>{
    if(params.scheduledReelsPhotoOnly){assert.equal(params.sceneOnly,true);repaired.push(params.title);}
    if(params.scheduledArtworkRepair) simplified.push(params.title);
    return scene;
   },
   verifyArtwork:async(image,params)=>{
    assert.equal(f.blobs.size,0);
    if(params.title==='Langkah 2' && rejected.length === 0){
     rejected.push(params.title);
     throw new ApiError(422,'Visual ditolak','scheduled_artwork_rejected');
    }
    if(params.scheduledReelsPhotoOnly){
     const {data,info}=await sharp(image).raw().toBuffer({resolveWithObject:true});
     assert.equal(info.width,720);
     assert.equal(info.height,1280);
     assert.ok(data.subarray(250*720*3,400*720*3).some(pixel=>pixel<60),'headline rendered over the photo');
     assert.ok(data[0]>220,'no full-frame dark overlay');
    }
    approved.set(params.title, image);
   },
   renderVideo:async({images,useReviewedFrames})=>{
    assert.equal(useReviewedFrames,true);
    assert.deepEqual(images, [opening, 'Langkah 2', 'Langkah 3', 'Langkah 4'].map(title => approved.get(title)));
    return {mp4:Buffer.from('test-video'),poster:scene,width:720,height:1280,durationSeconds:48,mimeType:'video/mp4'};
   },
  });
  assert.deepEqual(rejected,['Langkah 2']);
  assert.deepEqual(repaired.sort(),['Langkah 2','Langkah 2','Langkah 3','Langkah 4',opening]);
  assert.deepEqual(simplified,['Langkah 2']);
  assert.equal(draft.renderedVideo?.durationSeconds,48);
 }
});

test('an ungrounded scheduled script stops before image or voice work starts', async () => {
  const f = fixture();
  let reviews = 0;
  await assert.rejects(f.create({
    source: 'autonomous_agent',
    verifyScript: async ({ draft }) => {
      reviews++;
      assert.equal(draft.videoScenes?.length, 4);
      throw new ApiError(422, 'Klaim belum didukung.', 'scheduled_script_rejected');
    },
    renderImage: async () => assert.fail('image generation must wait for script review'),
    generateVoice: async () => assert.fail('voiceover must wait for script review'),
  }), error => error instanceof ApiError && error.code === 'scheduled_script_rejected');
  assert.equal(reviews, 1);
  assert.equal(f.blobs.size, 0);
});

test('scheduled feed rejects added originals that cover copy and saves only a reviewed final image', async () => {
  const f = fixture();
  const id = '123e4567-e89b-42d3-a456-426614174103';
  const storagePath = `workspaces/${f.ref.id}/vault/${id}.jpg`;
  const logo = await sharp({ create: { width: 160, height: 80, channels: 3, background: '#cc3322' } }).jpeg().toBuffer();
  const original = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
  const repaired = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#abcdee' } }).jpeg().toBuffer();
  f.database.values.set(`${f.ref.path}/server_assets/${id}`, { asset: { id, workspaceId: f.ref.id, title: 'Logo', mediaType: 'photo' }, storagePath });
  f.blobs.set(storagePath, logo);
  let accepted: Buffer | undefined;
  const reviewed: string[] = [];
  await f.create({
    format: 'single_post',
    source: 'autonomous_agent',
    referenceAssetIds: [id],
    referenceRoles: { [id]: 'logo' },
    renderImage: async params => params.scheduledArtworkRepair ? repaired : original,
    verifyArtwork: async (image, params, comparison) => {
      assert.equal(f.blobs.size, 1);
      const [red, , blue] = await sharp(image).extract({ left: 145, top: 100, width: 1, height: 1 }).raw().toBuffer();
      assert.ok(red > 170 && blue < 85, 'the original logo is already present in the reviewed image');
      reviewed.push(params.title);
      if (!params.scheduledArtworkRepair) {
        assert.equal(comparison, original);
        throw new ApiError(422, 'Logo menutupi teks.', 'scheduled_artwork_rejected');
      }
      assert.equal(comparison, repaired);
      accepted = image;
    },
  });
  assert.equal(reviewed.length, 2);
  assert.equal(reviewed[0], reviewed[1]);
  assert.equal([...f.blobs.values()].at(-1), accepted);
});

test('scheduled Reels checks the original logo and screenshot on the final frame before encoding', async () => {
 const f = fixture();
 const ids = ['123e4567-e89b-42d3-a456-426614174101', '123e4567-e89b-42d3-a456-426614174102'];
 const scene = await sharp({create:{width:1080,height:1920,channels:3,background:'white'}}).jpeg().toBuffer();
 for (const [index, id] of ids.entries()) {
  const storagePath = `workspaces/${f.ref.id}/vault/${id}.jpg`;
  const bytes = await sharp({create:{width:160,height:80,channels:3,background:index ? '#2244cc' : '#cc3322'}}).jpeg().toBuffer();
  f.database.values.set(`${f.ref.path}/server_assets/${id}`, {asset:{id,workspaceId:f.ref.id,title:'Asset',mediaType:'photo'},storagePath});
  f.blobs.set(storagePath, bytes);
 }
 let rejectedFrames = 0;
 await assert.rejects(f.create({
  source:'autonomous_agent',
  referenceAssetIds:ids,
  referenceRoles:{[ids[0]]:'logo',[ids[1]]:'screenshot'},
  renderImage:async()=>scene,
  verifyArtwork:async(image,params,beforeOriginalAssets)=>{
   assert.ok(beforeOriginalAssets);
   assert.deepEqual(beforeOriginalAssets, scene);
   const {data,info} = await sharp(image).raw().toBuffer({resolveWithObject:true});
   assert.equal(info.width,720);
   assert.equal(info.height,1280);
   const logo = (179 * info.width + 103) * info.channels;
   const screen = (775 * info.width + 327) * info.channels;
   assert.ok(data[logo] > 170 && data[logo+2] < 85, 'original logo visible');
   assert.ok(data[screen] < 85 && data[screen+2] > 170, 'original screenshot visible');
   if (params.title === 'Langkah 2') {
    rejectedFrames++;
    throw new ApiError(422,'Visual ditolak','scheduled_artwork_rejected');
   }
  },
  renderVideo:async()=>assert.fail('a rejected final frame must stop video rendering'),
 }), error => error instanceof ApiError && error.code === 'scheduled_artwork_rejected');
 assert.equal(rejectedFrames,2);
 assert.equal(f.blobs.size,2);
 assert.equal([...f.database.values.keys()].some(key => key.includes('/social_drafts/')), false);
});

async function studioReelsPhotoFixtures() {
 const dimensions = { width: 1080, height: 1920, channels: 3 as const };
 const disruptive = await sharp({ create: { ...dimensions, background: 'white' } })
   .composite(Array.from({ length: 6 }, (_, index) => ({
     input: { create: { width: 90, height: 1920, channels: 3, background: 'black' } },
     left: 90 + index * 180, top: 0,
   }))).jpeg().toBuffer();
 const clean = await sharp({ create: { ...dimensions, background: '#eef9ed' } }).jpeg().toBuffer();
 return { disruptive, clean };
}

test('Studio repairs only the cluttered Reels scene, leads with the subject title and dispatches the encoded MP4 once', async () => {
 const f = fixture();
 const topic = 'Cara Membahas Soal TKA';
 const { disruptive, clean } = await studioReelsPhotoFixtures();
 const imageRequests: Array<{ title: string; repaired: boolean }> = [];
 const verified = new Map<string, Buffer>();
 const visibleNarration = new Map<number, string>();
 let spokenScenes: readonly string[] | undefined;
 const { draft } = await f.create({
   topic,
   renderImage: async params => {
     const repaired = params.scheduledArtworkRepair === true;
     imageRequests.push({ title: params.title, repaired });
     return params.title === 'Langkah 2' && !repaired ? disruptive : clean;
   },
   verifyArtwork: async (image, params, photo) => {
     assert.equal(photo, clean, 'the verifier compares the final frame with the original selected photo');
     if (params.title === 'Langkah 2') assert.equal(params.scheduledArtworkRepair, true);
     const layout = params.scheduledReelsCopyBounds;
     assert.ok(layout?.supporting && layout.headline && layout.accent);
     assert.ok(layout.supporting.top >= layout.accent.top + layout.accent.height);
     assert.ok(params.reelsPhotoLayout?.copySweeps.supporting);
     visibleNarration.set(params.reelsPhotoLayout.sceneNumber, params.hook);
     verified.set(params.title, image);
   },
   generateVoice: async (script, options) => {
     spokenScenes = options?.sceneLines;
     return { pcm: Buffer.alloc(20 * 48000), sampleRate: 24000, transcript: script, model: 'gpt-realtime-2.1-mini' };
   },
   renderVideo: async params => {
     assert.equal(params.images.length, 4);
     assert.equal(params.motionLayers?.length, 4);
     assert.deepEqual(params.images, [topic, 'Langkah 2', 'Langkah 3', 'Langkah 4'].map(title => verified.get(title)));
     const headline = await sharp(params.images[0])
       .extract({ left: 30, top: 240, width: 600, height: 255 }).raw().toBuffer();
     assert.ok(headline.some(value => value < 75), 'the first encoded scene has readable dark copy');
     const sample = { left: 30, top: 660, width: 30, height: 40 };
     const unaffected = await sharp(params.images[1]).extract(sample).raw().toBuffer();
     const background = await sharp(clean).resize(720, 1280).extract(sample).raw().toBuffer();
     assert.ok(unaffected.every((value, index) => Math.abs(value - background[index]) <= 3),
       'the repaired photograph remains visible without a panel or wash');
     return renderReelsVideo(params);
   },
 });
 assert.deepEqual(imageRequests.filter(request => !request.repaired).map(request => request.title),
   [draft.title, 'Langkah 2', 'Langkah 3', 'Langkah 4']);
 assert.deepEqual(imageRequests.filter(request => request.repaired).map(request => request.title), ['Langkah 2']);
 assert.equal(draft.title, topic);
 assert.equal(draft.videoScenes?.[0].textOverlay, draft.title);
 assert.deepEqual([1, 2, 3, 4].map(index => visibleNarration.get(index)), spokenScenes);
 assert.equal(f.generationCount(), 1);
 assert.ok(draft.renderedVideo!.durationSeconds >= 20 && draft.renderedVideo!.durationSeconds <= 60);
 const sends: string[] = [];
 const reelPublisher = async (params: Parameters<typeof publishMetaReel>[0]) => {
   sends.push(params.channel);
   assert.equal(params.videoBytes.subarray(4, 8).toString(), 'ftyp');
   return { externalPostId: `test-${params.channel}` };
 };
 const publish = () => publishSocialContent(f.request(draft.id), { ...f.dependencies, reelPublisher });
 assert.equal((await publish()).draft.status, 'published');
 await publish();
 assert.deepEqual(sends, ['facebook', 'instagram']);
});

test('Studio stops before encoding or persisting when the one photo repair is still cluttered', async () => {
 const f = fixture();
 const { disruptive, clean } = await studioReelsPhotoFixtures();
 const attempts: boolean[] = [];
 await assert.rejects(f.create({
   renderImage: async params => {
     if (params.title !== 'Langkah 2') return clean;
     attempts.push(params.scheduledArtworkRepair === true);
     return disruptive;
   },
   renderVideo: async () => assert.fail('a scene without readable copy cannot be encoded'),
 }), (error: unknown) => error instanceof ApiError && error.code === 'reels_photo_layout_unreadable');
 assert.deepEqual(attempts, [false, true]);
 assert.equal(f.generationCount(), 1);
 assert.equal(f.blobs.size, 0);
 assert.ok(![...f.database.values.keys()].some(path => path.includes('/social_drafts/')));
});

test('Studio refuses to encode a Reels frame when semantic artwork review keeps finding an obstruction', async () => {
 const f = fixture();
 const { clean } = await studioReelsPhotoFixtures();
 const reviewAttempts: boolean[] = [];
 await assert.rejects(f.create({
   renderImage: async () => clean,
   verifyArtwork: async (_, params, photo) => {
     assert.equal(photo, clean);
     if (params.title !== 'Langkah 2') return;
     reviewAttempts.push(params.scheduledArtworkRepair === true);
     throw new ApiError(422, 'Teks menutupi wajah.', 'scheduled_artwork_rejected');
   },
   renderVideo: async () => assert.fail('a frame rejected by artwork review cannot be encoded'),
 }), (error: unknown) => error instanceof ApiError && error.code === 'scheduled_artwork_rejected');
 assert.deepEqual(reviewAttempts, [false, true]);
 assert.equal(f.blobs.size, 0);
 assert.ok(![...f.database.values.keys()].some(path => path.includes('/social_drafts/')));
});

test('scheduled Reels preserves wide headlines within safe areas and keeps overflow text whole', async () => {
 const wideHeadline = Array(6).fill('WWWWWWW').join(' ');
 const longName = Array(10).fill('Worldwide').join(' ');
 const { fitted, captionLines } = await prepareScheduledReelsCopy({
  headline:wideHeadline, businessName:longName, cta:'', website:'',
 }, true);
 const headline = fitted.find(item => item.key === 'headline');
 assert.ok(headline, 'headline fits after the safe-area expansion');
 assert.ok(headline.text.fontSize >= 72);
 assert.ok(headline.text.height > 298, 'headline exercises the expanded text area');
 assert.ok(headline.box.top + headline.text.height + 6 < 1038, 'no overlap with the screenshot frame');
 assert.deepEqual(captionLines,[longName]);

 const f = fixture();
 const record = f.database.values.get(f.ref.path)!;
 const snapshot = JSON.parse(record.snapshotJson);
 snapshot.brand.businessName = longName;
 record.snapshotJson = JSON.stringify(snapshot);
 const scene = await sharp({create:{width:720,height:1280,channels:3,background:'white'}}).jpeg().toBuffer();
 const firstSentence = 'Catat transaksi dengan rapi.';
 const {draft} = await f.create({
  source:'autonomous_agent',
  generate:async input=>{
   const draft = generateBrandContentDraft(input);
   draft.caption = `${firstSentence} Penjualan ${'penjualan '.repeat(214).trim()}.`;
   draft.videoScenes = Array.from({length:4}, (_, index)=>({
    sceneNumber:index+1, timeRange:'00:00', visualDirection:'Kasir mencatat transaksi',
    voiceover:'Mulai dengan mencatat penjualan dan pembelian.', textOverlay:wideHeadline,
   }));
   return {draft,engineMode:'deterministic_local'};
  },
  renderImage:async()=>scene,
  verifyArtwork:async(_,params)=>{
   assert.equal(params.scheduledReelsCopyBounds?.businessName,undefined);
   assert.ok(params.scheduledReelsCopyBounds?.headline);
  },
 });
 assert.ok(draft.caption.includes(firstSentence));
 assert.equal(draft.caption.split(longName).length,2);
 assert.match(draft.caption,/Voiceover menggunakan suara AI\./);
 assert.ok([...[draft.caption,draft.hashtags.join(' ')].filter(Boolean).join('\n\n')].length<=2200);
});

test('protected roles are applied to all four Reels images without entering image-edit references',async()=>{
 const f=fixture();const ids=Array.from({length:3},(_,i)=>`123e4567-e89b-42d3-a456-42661417400${i}`);
 for(const [index,id] of ids.entries()){const bytes=await sharp({create:{width:80,height:60,channels:3,background:['#cc3344','#2277aa','#aabbcc'][index]}}).jpeg().toBuffer();const storagePath=`workspaces/${f.ref.id}/vault/${id}.jpg`;f.database.values.set(`${f.ref.path}/server_assets/${id}`,{asset:{id,workspaceId:f.ref.id,title:`Ref ${index+1}`,mediaType:'photo'},storagePath});f.blobs.set(storagePath,bytes);}
 let images=0;const roles={[ids[0]]:'visual',[ids[1]]:'screenshot',[ids[2]]:'logo'} as const;
 const {draft}=await f.create({referenceAssetIds:ids,referenceRoles:roles,renderImage:async(input:any)=>{images++;assert.equal(input.sceneOnly,true);assert.equal(input.referenceImages.length,1);assert.deepEqual(input.referenceImages[0],f.blobs.get(`workspaces/${f.ref.id}/vault/${ids[0]}.jpg`));return sharp({create:{width:720,height:1280,channels:3,background:'white'}}).jpeg().toBuffer();}});
 assert.equal(images,4);assert.deepEqual(draft.referenceRoles,roles);assert.equal(draft.renderedVideo?.width,720);assert.equal(f.generationCount(),1);
});

test('Reels reports actual media/render/save stages and distinguishes failed voice from failed images', async () => {
  const f = fixture(); const stages: string[] = [];
  await f.create({ onProgress: event => stages.push(event.stage) });
  assert.deepEqual(stages, ['validation', 'script', 'media', 'compositing', 'rendering', 'saving']);
  for (const stage of ['voiceover', 'images', 'rendering']) {
    const failed = fixture();
    const fail = async () => { throw new Error('PRIVATE_REELS_DETAILS'); };
    await assert.rejects(failed.create(stage === 'voiceover' ? { generateVoice: fail } : stage === 'images' ? { renderImage: fail } : { renderVideo: fail }), (error: any) => error.stage === stage && !error.message.includes('PRIVATE_REELS_DETAILS'));
    assert.equal(failed.generationCount(), 1);
    assert.equal([...failed.database.values.keys()].some(key => key.includes('/social_drafts/')), false);
  }
});

test('switching Instagram login provider forces a new draft before publication quota or dispatch', async () => {
  const f = fixture(); const { draft } = await f.create();
  const key = `${f.ref.path}/private_meta_connections/instagram`;
  const connection = f.database.values.get(key)!;
  f.database.values.set(key, { ...connection, loginProvider: 'instagram' });
  let sent = 0;
  await assert.rejects(publishSocialContent(f.request(draft.id), { ...f.dependencies, reelPublisher: async () => { sent++; return { externalPostId: '900' }; } }), (error: unknown) => error instanceof ApiError && error.code === 'target_changed');
  assert.equal(sent, 0); assert.equal(f.count(), 0);
});

test('Reels generation stores real video metadata and private MP4 path, then publishes once to both bound accounts', async () => {
  const f=fixture();const seen:string[]=[];const opening='Promo akhir pekan';
  const {draft}=await f.create({topic:opening,renderImage:async p=>{assert.equal((p as {aspectRatio?:string}).aspectRatio,'9:16');seen.push(p.title);return sharp({create:{width:720,height:1280,channels:3,background:'#d0e0f0'}}).jpeg().toBuffer();},renderVideo:async p=>{assert.equal(p.images.length,4);for(const image of p.images){const meta=await sharp(image).metadata();assert.equal(meta.width,720);assert.equal(meta.height,1280);}assert.deepEqual(seen,[opening,'Langkah 2','Langkah 3','Langkah 4']);assert.equal(p.sampleRate,24000);return {mp4:Buffer.from('mock-mp4-output'),poster:await sharp({create:{width:720,height:1280,channels:3,background:'#ffffff'}}).jpeg().toBuffer(),width:720,height:1280,durationSeconds:25,mimeType:'video/mp4'};}});
  const record=f.database.values.get(`${f.ref.path}/social_drafts/${draft.id}`)!;
  assert.equal(draft.format,'short_video');assert.equal(draft.renderedVideo?.durationSeconds,25);assert.equal(draft.renderedVideo?.width,720);assert.match(draft.caption,/Voiceover menggunakan suara AI\./);assert.equal(seen.length,4);assert.equal(f.generationCount(),1);assert.equal(f.blobs.size,2);assert.match(record.videoStoragePath,/^workspaces\/workspace-a\/renders\/.+\.mp4$/);assert.equal('videoStoragePath' in draft,false);
  const sends:string[]=[];const reelPublisher=async(p:Parameters<typeof publishMetaReel>[0])=>{sends.push(p.channel);assert.deepEqual(p.videoBytes,Buffer.from('mock-mp4-output'));assert.equal(p.videoUrl,draft.renderedVideo!.url);assert.equal(p.accountId,p.channel==='facebook'?'100':'200');return{externalPostId:`remote-${p.channel}`};};
  const result=await publishSocialContent(f.request(draft.id),{...f.dependencies,reelPublisher});assert.equal(result.draft.status,'published');assert.equal(f.count(),1);
  await publishSocialContent(f.request(draft.id),{...f.dependencies,reelPublisher});assert.deepEqual(sends,['facebook','instagram']);assert.equal(f.count(),1);
});
test('Reels refuses source assets before generation cost and keeps failed media out of authoritative drafts',async()=>{
  const invalid=fixture();await assert.rejects(invalid.create({sourceAssetId:'123e4567-e89b-42d3-a456-426614174000'}));assert.equal(invalid.generationCount(),0);
  for(const failure of ['voice','image','render']){
    const f=fixture();let imagesFinished=0;
    await assert.rejects(f.create({renderImage:async()=>{await new Promise(r=>setTimeout(r,5));imagesFinished++;if(failure==='image'&&imagesFinished===1)throw new Error('image failed');return Buffer.from('image');},...(failure==='voice'?{generateVoice:async()=>{throw new Error('voice failed');}}:{}),...(failure==='render'?{renderVideo:async()=>{throw new Error('render failed');}}:{})}));
    assert.equal(imagesFinished,4);assert.equal([...f.database.values.keys()].filter(p=>p.includes('/social_drafts/')).length,0);
  }
});
test('missing and foreign MP4 paths or invalid video dimensions cannot reserve quota or dispatch',async()=>{
  for(const mode of ['missing','foreign','dimensions']){
    const f=fixture();const{draft}=await f.create();const record=f.database.values.get(`${f.ref.path}/social_drafts/${draft.id}`)!;
    if(mode==='missing')delete record.videoStoragePath;if(mode==='foreign')record.videoStoragePath='workspaces/another/renders/video.mp4';if(mode==='dimensions')record.draft.renderedVideo.width=1080;
    let calls=0;await assert.rejects(publishSocialContent(f.request(draft.id),{...f.dependencies,reelPublisher:async()=>{calls++;return{externalPostId:'unexpected'};}}));assert.equal(calls,0);assert.equal(f.count(),0);
  }
});
test('Reels publication accepts35/59.9/60s and rejects over60 before quota or provider dispatch',async()=>{for(const seconds of[35,59.9,60,60.01]){const f=fixture();const{draft}=await f.create();const stored=f.database.values.get(`${f.ref.path}/social_drafts/${draft.id}`)!;stored.draft.renderedVideo.durationSeconds=seconds;stored.draft.videoDurationSeconds=seconds;let calls=0;const publish=()=>publishSocialContent(f.request(draft.id),{...f.dependencies,reelPublisher:async()=>{calls++;return{externalPostId:'confirmed'};}});if(seconds>60){await assert.rejects(publish());assert.equal(calls,0);assert.equal(f.count(),0);}else{const result=await publish();assert.equal(result.draft.status,'published');assert.equal(calls,2);assert.equal(f.count(),1);}}});

test('partial Reels retry sends only the failed channel and unknown delivery blocks resend',async()=>{
  const f=fixture();const{draft}=await f.create();const sends:string[]=[];let retry=false;
  const reelPublisher:NonNullable<NonNullable<Parameters<typeof publishSocialContent>[1]>['reelPublisher']>=async p=>{sends.push(p.channel);if(p.channel==='instagram'&&!retry)throw new MetaRequestError('rejected');return{externalPostId:'confirmed'};};
  const first=await publishSocialContent(f.request(draft.id),{...f.dependencies,reelPublisher});assert.equal(first.draft.status,'partially_published');retry=true;await publishSocialContent(f.request(draft.id),{...f.dependencies,reelPublisher});assert.deepEqual(sends,['facebook','instagram','instagram']);assert.equal(f.count(),1);
  const unknown=fixture();const other=await unknown.create();let calls=0;const uncertain=async()=>{calls++;throw new MetaRequestError('uncertain',true);};const result=await publishSocialContent(unknown.request(other.draft.id),{...unknown.dependencies,reelPublisher:uncertain});assert.equal(result.draft.status,'needs_attention');assert.equal(unknown.count(),1);await assert.rejects(publishSocialContent(unknown.request(other.draft.id),{...unknown.dependencies,reelPublisher:uncertain}));assert.equal(calls,2);
});

test('a scheduled Reels retry reuses its approved script, good scenes and voiceover', async () => {
  const f = fixture();
  const job = f.database.collection('auto_content_rules').doc('rule').collection('jobs').doc('slot');
  await job.create({ state: 'generating' });
  const id = 'draft_scheduled-reel';
  const photo = await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#daebe5' } }).jpeg().toBuffer();
  const titles = ['Promo akhir pekan', 'Langkah 2', 'Langkah 3', 'Langkah 4'];
  const imageCalls = [0, 0, 0, 0];
  let voiceCalls = 0;
  let scriptChecks = 0;
  let firstAttempt = true;
  const options: NonNullable<Parameters<typeof f.create>[0]> = {
    source: 'autonomous_agent',
    topic: titles[0],
    scheduledDraft: { id, quotaJob: job as never, scheduledAt: Date.now(), persist: (ref, record) => ref.create(record).then(() => {}) },
    verifyScript: async () => { scriptChecks++; },
    renderImage: async ({ title }) => {
      const sceneIndex = titles.indexOf(title);
      assert.ok(sceneIndex >= 0);
      imageCalls[sceneIndex]++;
      return photo;
    },
    verifyArtwork: async (_image, { title }) => {
      if (firstAttempt && title === 'Langkah 3') throw new ApiError(422, 'Visual ditolak', 'scheduled_artwork_rejected');
    },
    generateVoice: async script => {
      voiceCalls++;
      return { pcm: Buffer.alloc(960_000), sampleRate: 24000, transcript: script, model: 'gpt-realtime-2.1-mini', sceneDurations: [4, 6, 7, 3] };
    },
    renderVideo: async ({ images, motionLayers, sceneWeights }) => {
      assert.equal(motionLayers?.length, 4);
      assert.deepEqual(sceneWeights, [4, 6, 7, 3]);
      return { mp4: Buffer.from('test-media'), poster: images[0], width: 720, height: 1280, durationSeconds: 20, mimeType: 'video/mp4' };
    },
  };

  await assert.rejects(f.create(options), error => error instanceof ApiError && error.code === 'scheduled_artwork_rejected');
  assert.deepEqual(imageCalls, [1, 1, 2, 1]);
  assert.equal(f.blobs.size, 5);
  assert.ok([...f.blobs.keys()].every(path => path.startsWith('private_reels_checkpoints/')));
  assert.equal(f.database.values.has(`${f.ref.path}/social_drafts/${id}`), false);

  firstAttempt = false;
  const result = await f.create({ ...options, recoverScheduledReelsArtwork: 'photo' });
  assert.equal(result.draft.id, id);
  assert.deepEqual(imageCalls, [1, 1, 3, 1]);
  assert.equal(voiceCalls, 1);
  assert.equal(scriptChecks, 1);
  assert.equal(f.generateCalls(), 1);
  assert.equal(f.generationCount(), 1);
  assert.ok([...f.blobs.keys()].every(path => path.includes('/renders/')));
});

test('a Studio Reels retry keeps reviewed frames and voice while rebuilding only the rejected scene', async () => {
  const f = fixture();
  const operationId = 'b9c1bfd1-5cd4-4ca4-b61a-4d7214f7b610';
  const job = f.ref.collection('generation_jobs').doc(operationId);
  await job.create({ state: 'running', startedAt: Date.now() });
  const photo = await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#daebe5' } }).jpeg().toBuffer();
  const titles = ['Promo akhir pekan', 'Langkah 2', 'Langkah 3', 'Langkah 4'];
  const imageCalls = [0, 0, 0, 0];
  let voiceCalls = 0;
  let firstAttempt = true;
  const feedback = 'Move the focal hands out of the closing text region.';
  const repair = studioGenerationCheckpoint(job as never, async () => {}, values => job.update(values)).studioArtworkRepair;
  const options: NonNullable<Parameters<typeof f.create>[0]> = {
    operationId, studioJob: job as never, studioArtworkRepair: repair, topic: titles[0],
    generate: async input => {
      const draft = generateBrandContentDraft(input);
      draft.qualityReview.passed = false;
      draft.videoScenes = titles.map((textOverlay, index) => ({
        sceneNumber: index + 1, timeRange: `${index * 5}:00`, visualDirection: 'Seorang pelanggan membaca menu kafe.',
        voiceover: 'Mulai dari satu pilihan, pahami kelebihannya, lalu pilih menu yang paling cocok untukmu.', textOverlay,
      }));
      return { draft, engineMode: 'deterministic_local' };
    },
    renderImage: async ({ title, artworkRepairFeedback, scheduledArtworkRepair }) => {
      imageCalls[titles.indexOf(title)]++;
      if (title === 'Langkah 3' && imageCalls[2] > 1) {
        assert.equal(artworkRepairFeedback?.description, feedback, 'the actual review guides both the immediate retry and the resumed request');
        assert.equal(scheduledArtworkRepair, true);
      }
      return photo;
    },
    verifyArtwork: async (image, params, original) => {
      if (firstAttempt && params.title === 'Langkah 3') await verifyScheduledArtwork(image, params, original, {
        responses: { create: async () => ({ status: 'completed', output_text: JSON.stringify({ visibleCopy: '', layoutPasses: false, layoutReason: feedback }) }) },
      } as never);
    },
    generateVoice: async script => {
      voiceCalls++;
      return { pcm: Buffer.alloc(960_000), sampleRate: 24000, transcript: script, model: 'gpt-realtime-2.1-mini', sceneDurations: [4, 6, 7, 3] };
    },
  };

  await assert.rejects(f.create(options), { code: 'reels_photo_layout_unreadable' });
  assert.deepEqual(imageCalls, [1, 1, 2, 1]);
  assert.equal((await repair.load(2))?.description, feedback, 'repair observations survive the worker request');
  assert.equal(f.blobs.size, 5);
  firstAttempt = false;
  const result = await f.create(options);
  assert.equal(result.draft.id, `draft_${operationId}`);
  assert.equal(result.draft.status, 'draft');
  assert.deepEqual(imageCalls, [1, 1, 3, 1]);
  assert.equal(voiceCalls, 1);
  assert.equal(f.generateCalls(), 1);
  assert.equal(f.generationCount(), 1);
  assert.ok([...f.blobs.keys()].every(path => path.includes('/renders/')));
});

test('abandoned Reels checkpoints expire during the same day without touching active or live media', async () => {
  const now = Date.parse('2026-11-13T03:00:00+07:00');
  const folder = (expiry: number) => `private_reels_checkpoints/${String(expiry).padStart(16, '0')}/`;
  const abandoned = `${folder(now - 1_000)}workspace/draft_example/frame-0.jpg`;
  const current = `${folder(now + 1_000)}workspace/draft_current/frame-0.jpg`;
  const published = 'workspaces/workspace/renders/final.jpg';
  const deleted: string[] = [];
  await sweepExpiredReelsCheckpoints(now, (() => ({
    getFiles: async (options: { endOffset: string; prefix: string }) => {
      assert.equal(options.prefix, 'private_reels_checkpoints/');
      assert.equal(options.endOffset, folder(now));
      return [[abandoned, current, published].map(name => ({ name, delete: async () => { deleted.push(name); } }))];
    },
  })) as never);
  assert.deepEqual(deleted, [abandoned]);
});

test('Reels checkpoint rejects any index beyond its four scene files before storage or rendering', async () => {
  const checkpoint = scheduledReelsCheckpoint(() => { throw new Error('Unexpected storage access'); },
    'workspace', 'draft_example', Date.now(), { input: {}, fingerprint: 'test', images: [] });
  const render = async () => { throw new Error('Unexpected render'); };
  for (const index of [-1, 1.5, 4, Number.NaN]) await assert.rejects(checkpoint.frame(index, render), RangeError);
});

test('Hero Motion AI animates scene 0, preserves quota on provider error, and blocks after monthly exhaustion', async () => {
  const f = fixture();
  const fakeHeroMp4 = Buffer.concat([Buffer.from('00000018', 'hex'), Buffer.from('ftypmp42'), Buffer.alloc(512, 2)]);
  const stages: string[] = [];
  let heroLayerCount = 0;

  // 1. Provider failure during Hero Motion must NOT consume monthly video_motion quota.
  await assert.rejects(
    f.create({
      reelsMotionMode: 'hero_ai',
      onProgress: ({ stage }) => stages.push(stage),
      generateHeroMotion: async () => {
        throw new ApiError(503, 'Layanan gerak video AI sementara penuh.', 'reels_motion_unavailable');
      },
    }),
    (err: unknown) => (err as { code?: string; stage?: string })?.code === 'reels_motion_unavailable' && (err as { stage?: string })?.stage === 'video_motion',
  );
  assert.ok(stages.includes('video_motion'));

  // 2. Successful Hero Motion passes video buffer on layer 0 only, records draft metadata, and consumes 1/1 Free Trial quota.
  stages.length = 0;
  const succeeded = await f.create({
    reelsStyle: 'city',
    reelsMotionMode: 'hero_ai',
    onProgress: ({ stage }) => stages.push(stage),
    generateHeroMotion: async () => ({ mp4: fakeHeroMp4, model: 'veo-3.1-fast-generate-001' }),
    renderVideo: async params => {
      assert.equal(params.style, 'city');
      assert.equal(params.music, 'pop');
      assert.equal(params.objects, undefined);
      heroLayerCount = params.motionLayers?.filter(layer => Boolean(layer.video)).length ?? 0;
      assert.deepEqual(params.motionLayers?.[0]?.video, fakeHeroMp4);
      return {
        mp4: Buffer.from('mock-hybrid-mp4'),
        poster: await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#ffffff' } }).jpeg().toBuffer(),
        width: 720, height: 1280, durationSeconds: 22, mimeType: 'video/mp4',
      };
    },
  });
  assert.equal(heroLayerCount, 1);
  assert.equal(succeeded.draft.reelsStyle, 'city');
  assert.equal(succeeded.draft.reelsMusic, 'pop');
  assert.equal(succeeded.draft.reelsMotionMode, 'hero_ai');
  assert.equal(succeeded.draft.videoMotionModel, 'veo-3.1-fast-generate-001');
  assert.equal(succeeded.videoMotionQuota?.used, 1);
  assert.equal(succeeded.videoMotionQuota?.monthlyLimit, 1);
  assert.ok(stages.includes('video_motion'));

  // 3. Second Hero Motion request on Free Trial fails with 429 BEFORE creating another script/image/hero clip.
  let secondAiCalls = 0;
  await assert.rejects(
    f.create({
      reelsMotionMode: 'hero_ai',
      generate: async () => { secondAiCalls++; throw new Error('Should not run'); },
      generateHeroMotion: async () => { secondAiCalls++; return { mp4: fakeHeroMp4, model: 'veo-3.1-fast-generate-001' }; },
    }),
    (err: unknown) => err instanceof ApiError && err.status === 429 && err.code === 'monthly_video_motion_quota_exhausted',
  );
  assert.equal(secondAiCalls, 0);

  // 4. Standard Reels mode remains available even after monthly Hero Motion quota is exhausted.
  const standardFallback = await f.create({ reelsMotionMode: 'standard' });
  assert.equal(standardFallback.draft.reelsMotionMode, undefined);
});

test('Full Motion AI animates all 4 scenes, consumes 4 credits, enforces remaining credits, and records aiCost', async () => {
  const f = fixture();
  const ws = f.database.values.get(f.ref.path)!;
  ws.subscriptionPlanId = 'starter_500k';
  ws.subscriptionPaidUntilMs = Date.now() + 14 * 86_400_000;
  f.database.values.set(f.ref.path, ws);

  const fakeClipMp4 = Buffer.concat([Buffer.from('00000018', 'hex'), Buffer.from('ftypmp42'), Buffer.alloc(512, 3)]);
  let motionCalls = 0;
  let videoLayerCount = 0;

  const fullResult = await f.create({
    reelsMotionMode: 'full_ai',
    generate: async input => {
      const built = generateBrandContentDraft(input);
      built.videoScenes = Array.from({ length: 4 }, (_, index) => ({ sceneNumber: index + 1, timeRange: `${index * 5}:00`, visualDirection: `Adegan ${index + 1}`, voiceover: 'Mulai dari satu topik, kerjakan latihan, lalu pahami kesalahan sebelum mencoba lagi.', textOverlay: `Langkah ${index + 1}` }));
      return { draft: built, engineMode: 'openai_live' };
    },
    generateHeroMotion: async () => {
      motionCalls++;
      return { mp4: fakeClipMp4, model: 'veo-3.1-fast-generate-001' };
    },
    renderVideo: async params => {
      videoLayerCount = params.motionLayers?.filter(layer => Boolean(layer.video)).length ?? 0;
      for (let i = 0; i < 4; i++) assert.deepEqual(params.motionLayers?.[i]?.video, fakeClipMp4);
      return {
        mp4: Buffer.from('mock-full-motion-mp4'),
        poster: await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#ffffff' } }).jpeg().toBuffer(),
        width: 720, height: 1280, durationSeconds: 26, mimeType: 'video/mp4',
      };
    },
  });

  assert.equal(motionCalls, 4);
  assert.equal(videoLayerCount, 4);
  assert.equal(fullResult.draft.reelsMotionMode, 'full_ai');
  assert.equal(fullResult.videoMotionQuota?.used, 4);
  assert.equal(fullResult.videoMotionQuota?.monthlyLimit, 5);
  assert.ok(fullResult.draft.aiCost);
  assert.equal(fullResult.draft.aiCost?.items.find(item => item.stage === 'video_motion')?.quantityLabel, '4 klip × 6 dtk');
  assert.ok((fullResult.draft.aiCost?.totalIdr ?? 0) > 35_000);

  // Only 1 credit remains on Starter (4/5 used), so another Full Motion AI fails before calling AI.
  let blockedCalls = 0;
  await assert.rejects(
    f.create({
      reelsMotionMode: 'full_ai',
      generate: async () => { blockedCalls++; throw new Error('Should not run'); },
      generateHeroMotion: async () => { blockedCalls++; return { mp4: fakeClipMp4, model: 'veo-3.1-fast-generate-001' }; },
    }),
    (err: unknown) => err instanceof ApiError && err.status === 429 && err.code === 'monthly_video_motion_quota_exhausted',
  );
  assert.equal(blockedCalls, 0);

  // Hero Motion AI (1 credit) still succeeds using the final 1 credit (5/5).
  const finalHero = await f.create({
    reelsMotionMode: 'hero_ai',
    generateHeroMotion: async () => ({ mp4: fakeClipMp4, model: 'veo-3.1-fast-generate-001' }),
  });
  assert.equal(finalHero.draft.reelsMotionMode, 'hero_ai');
  assert.equal(finalHero.videoMotionQuota?.used, 5);
});

test('selected real IG/FB account overrides personal workspace owner name without breaking fingerprint', async () => {
  const f = fixture();
  const ws = f.database.values.get(f.ref.path)!;
  const snap = JSON.parse(ws.snapshotJson);
  snap.brand.businessName = 'Danu Saputra';
  ws.snapshotJson = JSON.stringify(snap);
  f.database.values.set(f.ref.path, ws);
  f.database.values.set(`${f.ref.path}/private_meta_connections/facebook`, {
    channel: 'facebook', accountId: '100', pageId: '100', accountName: 'Students FEST', handle: 'Students FEST', encryptedToken: 'test', expiresAt: Date.now() + 60_000,
  });
  f.database.values.set(`${f.ref.path}/private_meta_connections/instagram`, {
    channel: 'instagram', accountId: '200', pageId: '100', accountName: 'students_fest', handle: '@students_fest', encryptedToken: 'test', expiresAt: Date.now() + 60_000,
  });

  let agentBrandName = '';
  let receivedTopic = '';
  const result = await f.create({
    topic: '',
    generate: async input => {
      agentBrandName = input.brand.businessName;
      receivedTopic = input.customTopic || '';
      const built = generateBrandContentDraft(input);
      built.videoScenes = Array.from({ length: 4 }, (_, index) => ({ sceneNumber: index + 1, timeRange: `${index * 5}:00`, visualDirection: `Adegan ${index + 1}`, voiceover: 'Mulai dari satu topik, kerjakan latihan, lalu pahami kesalahan sebelum mencoba lagi.', textOverlay: index === 0 ? `Mengenal ${input.brand.businessName}` : `Langkah ${index + 1}` }));
      return { draft: built, engineMode: 'openai_live' };
    },
  });

  assert.equal(agentBrandName, 'Students FEST');
  assert.match(receivedTopic, /Students FEST/);
  assert.ok(!result.draft.visualText?.includes('Danu Saputra'));
});


test('Reels style reaches all four scenes without requesting motion credits and rejects invalid styles', async () => {
  const f = fixture();
  await assert.rejects(f.create({ reelsStyle: '../pop' }));
  await assert.rejects(f.create({ reelsMusic: 'unknown' }));
  await assert.rejects(f.create({ format: 'carousel', reelsMusic: 'pop' }), /hanya tersedia/);
  await assert.rejects(f.create({ format: 'single_post', reelsStyle: 'city' }), /hanya tersedia/);
  assert.equal(f.generateCalls(), 0);
  for (const style of ['pop', 'dawn']) {
    const { draft, videoMotionQuota } = await f.create({ reelsStyle: style, reelsMusic: style === 'pop' ? 'none' : 'electro' });
    assert.equal(draft.reelsMusic, style === 'pop' ? 'none' : 'electro');
    assert.equal(draft.reelsStyle, style);
    assert.equal(draft.reelsMotionMode, undefined);
    assert.equal(videoMotionQuota, undefined);
    assert.equal(draft.videoScenes?.length, 4);
    draft.videoScenes?.forEach((scene, i) => {
      assert.match(scene.visualDirection, style === 'dawn' ? /Warm dawn/ : style === 'pop' ? /stylized 3D animated scene/ : /handcrafted miniature 3D/);
      assert.ok(scene.visualDirection.endsWith('Adegan pelajar ' + (i + 1)));
    });
  }
});

test('Studio forwards the selected visual style to every scene and the renderer', async () => {
  const f = fixture();
  let scenes = 0;
  let rendered = false;
  await f.create({ reelsStyle: 'pop', renderImage: async params => {
    scenes++;
    assert.equal(params.reelsVisualStyle, 'pop');
    return sharp({ create: { width: 10, height: 10, channels: 3, background: 'white' } }).jpeg().toBuffer();
  }, renderVideo: async params => {
    rendered = true;
    assert.equal(params.style, 'pop');
    return { mp4: Buffer.from('video'), poster: params.images[0], width: 720, height: 1280, durationSeconds: 25, mimeType: 'video/mp4' };
  } });
  assert.equal(scenes, 4);
  assert.equal(rendered, true);
});
