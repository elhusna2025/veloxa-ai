import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { approvedSeries, nextStep, startSeries, finishSeries, seriesRoute } from './youtube-series';
import { checkOrder, seriesPlan, seriesProvider } from './youtube-series-provider';

const id='x'.repeat(43),channelId='UC'+'a'.repeat(22),digest='a'.repeat(64);
const plan=seriesPlan.parse({
  workspaceId:'ws_owner',ownerUid:'owner',channelId,playlistId:'PLfixture',total:16,
  seriesName:'Sample',due:100,expires:200,
  entries:Array.from({length:7},(_,i)=>({n:i+10,title:'Part '+(i+10)+'/16 • Sample | Chapter',
    description:'Description',hashes:{mp4:digest,jpg:digest,srt:digest}})),
});
const [entry]=plan.entries;
const rows=Array.from({length:10},(_,i)=>({snippet:{title:'Part '+String(i+1).padStart(2,'0')+'/16 • Sample | Chapter',
  resourceId:{videoId:String(i+1).padStart(11,'0')}}}));
const prev=rows.slice(0,9), current=rows[9].snippet.resourceId.videoId;

test('exact approval excludes changed channel, file, title, publishing time and job',()=>{
  const binding=createHash('sha256').update(JSON.stringify([id,plan])).digest('hex');
  assert.deepEqual(approvedSeries(id,{...plan,status:'armed'},binding),plan);
  for(const change of [{due:101},{channelId:'UC'+'b'.repeat(22)},{playlistId:'PLother'},
    {entries:[{...entry,title:entry.title+'!'},...plan.entries.slice(1)]},
    {entries:[{...entry,hashes:{...entry.hashes,mp4:'b'.repeat(64)}},...plan.entries.slice(1)]}])
    assert.throws(()=>approvedSeries(id,{...plan,...change},binding));
  assert.throws(()=>approvedSeries('y'.repeat(43),plan,binding));
  assert.throws(()=>seriesPlan.parse({...plan,entries:plan.entries.slice().reverse()}));
});

test('no dispatch before approval or deadline, after ambiguous insert, or during revocation',()=>{
  const job={index:0,results:[],status:'armed',nextRunAt:100};
  assert.equal(nextStep(job,plan,99),'wait');
  assert.equal(nextStep({...job,status:'awaiting_consent'},plan,100),'wait');
  assert.equal(nextStep(job,plan,100),'upload');
  assert.equal(nextStep({...job,sending:true},plan,101),'uncertain_upload');
  assert.equal(nextStep({...job,videoId:current},plan,110),'verify');
  assert.equal(nextStep({...job,index:1},plan,110),'invalid_progress');
  assert.equal(nextStep(job,plan,200),'expired');
  assert.equal(nextStep({...job,status:'cleanup'},plan,201),'cleanup');
});

test('playlist continuity, uploads and raw draft names prevent duplicates',()=>{
  assert.equal(checkOrder(plan,entry,prev,prev),false);
  assert.equal(checkOrder(plan,entry,rows,rows,current),true);
  assert.throws(()=>checkOrder(plan,entry,prev.slice(1),prev),/playlist_order/);
  assert.throws(()=>checkOrder(plan,entry,prev.slice().reverse(),prev),/playlist_order/);
  assert.throws(()=>checkOrder(plan,entry,prev,rows),/duplicate_or_draft/);
  assert.throws(()=>checkOrder(plan,entry,prev,[{snippet:{title:'Part 10 - Sample',resourceId:{videoId:current}}}]),/duplicate_or_draft/);
});

test('fail closed on wrong account and private video, wait while processing',async()=>{
  const api=(privacyStatus:string,uploadStatus:string)=>seriesProvider('fixture',async()=>Response.json({items:[
    {id:'UC'+'b'.repeat(22),contentDetails:{relatedPlaylists:{uploads:'UUfixture'}},
      snippet:{title:entry.title,channelId},status:{privacyStatus,uploadStatus}},
  ]}));
  await assert.rejects(api('public','processed').check(plan,entry),/wrong_channel/);
  await assert.rejects(api('private','processed').verify(plan,entry,current),/not_public/);
  assert.equal(await api('public','uploaded').verify(plan,entry,current),false);
  assert.equal(await api('public','processed').verify(plan,entry,current),true);
});

test('one upload only, public education metadata, subtitle, thumbnail fallback and playlist',async()=>{
  const calls:string[]=[];
  const api=seriesProvider('fixture',async(url,opts)=>{
    const path=new URL(String(url)).pathname;
    calls.push(path);
    if (path.endsWith('/videos')) {
      const payload=Buffer.from(opts?.body as Uint8Array).toString();
      for(const value of [entry.title,'"categoryId":"27"','"privacyStatus":"public"','"selfDeclaredMadeForKids":false','"containsSyntheticMedia":true'])
        assert.ok(payload.includes(value));
      return Response.json({id:current});
    }
    if (path.endsWith('/thumbnails/set')) return Response.json({error:{errors:[{reason:'uploadRateLimitExceeded'}]}},{status:429});
    return Response.json({items:[]});
  });
  assert.equal(await api.upload(entry,Buffer.from('file')),current);
  assert.equal(await api.extras(plan,current,Buffer.from('srt'),Buffer.from('jpg'),false),'automatic');
  assert.deepEqual(calls,['/upload/youtube/v3/videos','/youtube/v3/captions','/upload/youtube/v3/captions',
    '/upload/youtube/v3/thumbnails/set','/youtube/v3/playlistItems']);
});

test('malformed consent URLs cannot start or finish authorization',async()=>{
  assert.equal((await startSeries(new Request('https://example.org/?id=x'))).status,403);
  assert.equal((await finishSeries(new Request('https://example.org/?state=series_x'))).status,403);
});

test('App Hosting internal origin accepts only the expected route with optional trailing slash',()=>{
  const path='/api/veloxa/youtube/callback';
  for (const origin of ['http://localhost:8080','https://internal.run.app']) {
    assert.ok(seriesRoute(new URL(path+'/?state=fixture',origin),path));
    assert.ok(seriesRoute(new URL(path,origin),path));
    assert.ok(!seriesRoute(new URL(path+'/other',origin),path));
  }
});
