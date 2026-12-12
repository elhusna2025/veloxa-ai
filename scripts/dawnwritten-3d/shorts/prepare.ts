// Admin-only import of a trusted local render. Never execute code from storage.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { adminBucket, adminDb } from '../../../src/lib/server/firebase';
import { resolveBusinessContext } from '../../../src/lib/server/business-contexts';
import { dawnwrittenChannelId, digestTrack, mixShort, shortPlan } from '../../../src/lib/server/dawnwritten-short';
import { youtubeProductionSettings } from '../../../src/lib/youtube-production';
import { DEFAULT_CONTENT_MODELS } from '../../../src/lib/admin-settings';

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function main() {
  const [root, manifest, workspace, business, flag] = process.argv.slice(2);
  assert(root && manifest && (!flag || flag === '--attach'));
  const plan = shortPlan.parse(JSON.parse(await readFile(manifest, 'utf8')));
  const picture = await readFile(join(root, 'picture.mp4')), score = await readFile(join(root, 'rain.wav'));
  assert(picture.length <= 96 * 1024 ** 2 && score.length <= 20 * 1024 ** 2);
  const shortTracks = { picture: digestTrack(picture), score: digestTrack(score), gainDb: plan.gainDb };
  const fingerprint = digest([plan, shortTracks]);
  const master = await mixShort(picture, score, shortTracks, plan.seconds);
  const review = join(root, 'review.mp4');
  if (!flag) await writeFile(review, master, { flag: 'wx' });
  else assert.equal(digestTrack(master), digestTrack(await readFile(review)), 'Review the new mix first.');
  execFileSync(ffmpeg.path, ['-nostdin', '-v', 'error', '-xerror', '-i', review, '-f', 'null', '-'], { timeout: 90000 });
  console.log('Checked', plan.title, plan.seconds, 'seconds', plan.shots.length, 'shots', digestTrack(master));
  if (!flag) return;

  assert(workspace && business);
  const db = adminDb(), ws = db.collection('workspaces').doc(workspace);
  const check = async (tx: FirebaseFirestore.Transaction) => {
    const data = (await tx.get(ws)).data();
    assert(data && data.ownerUid);
    const channel = await tx.get(ws.collection('private_youtube_connections').doc(business));
    assert.equal(channel.get('channelId'), dawnwrittenChannelId);
    const { context } = await resolveBusinessContext(ws, data, business, tx);
    return { ownerUid: data.ownerUid as string, brand: context.brand };
  };
  const { ownerUid } = await db.runTransaction(check);
  const scope = digest([workspace, business, ownerUid]);
  // Content-addressed UUID. Re-running an import never replaces a prior draft.
  const id = fingerprint.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-5$3-8$4-$5');
  const ref = db.collection('private_youtube_productions').doc(scope + '_' + id);
  if ((await ref.get()).exists) { console.log('Already saved', id); return; }
  for (const [name, data, contentType] of [['picture.mp4', picture, 'video/mp4'], ['score.wav', score, 'audio/wav']] as const) {
    const file = adminBucket().file('private-youtube-productions/' + ref.id + '/' + name);
    try {
      await file.save(data, { resumable: true, validation: 'crc32c', preconditionOpts: { ifGenerationMatch: 0 },
        metadata: { contentType, cacheControl: 'private, no-store' } });
    } catch (error) {
      if ((error as { code?: number }).code !== 412) throw error;
      assert.equal(digestTrack((await file.download())[0]), digestTrack(data));
    }
  }
  const settings = youtubeProductionSettings.parse({ kind: 'short', minutes: 1, genre: 'fiction',
    topic: plan.title, language: 'en-US', voice: 'achird' });
  await db.runTransaction(async tx => {
    const current = await check(tx);
    assert.equal(current.ownerUid, ownerUid);
    const now = Date.now();
    tx.create(ref, { id, workspaceId: workspace, businessId: business, ...current, settings, models: DEFAULT_CONTENT_MODELS,
      fingerprint, shortTracks, shortFilm: { seconds: plan.seconds, shots: plan.shots },
      outline: { title: plan.title, description: plan.description, chapters: [] },
      state: 'script_review', revision: 1, createdAt: now, updatedAt: now, lease: null, nextRunAt: Number.MAX_SAFE_INTEGER,
      scriptIndex: 0, sceneCounts: [], portraitIndex: 0, imageIndex: 0, audioIndex: 0, renderIndex: 0, totalFrames: 0, attempts: 0,
      completedScenes: 0, listKey: scope + ':' + String(9_999_999_999_999 - now).padStart(13, '0') + ':' + id });
  });
  console.log('Private review', id);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
