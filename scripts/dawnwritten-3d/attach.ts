/** Admin-only. Publish a complete private pack to one unchanged, unapproved draft. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { strict as assert } from 'node:assert';
import ffprobe from 'ffprobe-static';
import { adminBucket, adminDb } from '../../src/lib/server/firebase';
import { animationName, completeAnimation } from '../../src/lib/server/youtube-animation';

async function main() {
  const [key, workspace, business, root, flag] = process.argv.slice(2);
  assert(/^[a-f0-9]{64}_[a-f0-9-]{36}$/.test(key) && workspace && business && root);
  const db = adminDb(), ref = db.collection('private_youtube_productions').doc(key);
  const script = JSON.parse(await readFile(join(root, 'scenes.json'), 'utf8'));
  const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
  const hash = digest(JSON.stringify(script));
  assert.equal(hash, '054ad8dc48e2d85a9b11354acd19c2beaaaef217eefc2e691024a4fc33ad0c1a');
  const counts = script.map((b: { scenes: string[] }) => b.scenes.length);
  const id = digest(hash + digest(await readFile('scripts/dawnwritten-3d/film.py')) + digest(await readFile('scripts/dawnwritten-3d/stage.py')));
  const pack = { id, frames: Array<number>(counts.reduce((a: number, b: number) => a+b, 0)).fill(0) };
  async function check(tx: FirebaseFirestore.Transaction) {
    const job = (await tx.get(ref)).data()!;
    assert(job.workspaceId === workspace && job.businessId === business && job.state === 'script_review');
    assert(job.settings.kind === 'video' && !job.settings.characters.length && !job.lease && !job.imageIndex && !job.renderIndex);
    assert.equal((await tx.get(db.collection('workspaces').doc(workspace))).data()?.ownerUid, job.ownerUid);
    assert.deepEqual(job.sceneCounts, counts);
    const blocks = await tx.get(ref.collection('blocks').orderBy('index'));
    assert.deepEqual(blocks.docs.map(d => ({ chapter: d.get('chapter'), scenes: d.get('scenes').map((s: { narration: string }) => s.narration) })), script);
    return job.revision;
  }
  const revision = await db.runTransaction(check);
  console.log('Draft checked', revision, pack.frames.length);
  if (flag !== '--attach') return;
  const deadline = Date.now() + 60*60_000;
  while (pack.frames.includes(0)) {
    assert(Date.now() < deadline, 'Render not complete');
    let found = false;
    for (let i = 0; i < pack.frames.length; i++) {
      if (pack.frames[i]) continue;
      const file = join(root, 'pack', i + '.mp4');
      const bytes = await readFile(file).catch(e => { if (e.code !== 'ENOENT') throw e; });
      if (!bytes) continue;
      found = true;
      assert(bytes.length < 20*1024*1024);
      const streams = JSON.parse(execFileSync(ffprobe.path, ['-v','error','-show_streams','-of','json',file],{encoding:'utf8'})).streams;
      assert.equal(streams.length, 1);
      const [s] = streams;
      assert(s.width === 1280 && s.height === 720 && s.codec_name === 'h264' && s.avg_frame_rate === '15/1');
      const object = adminBucket().file('private-youtube-productions/' + key + '/' + animationName(pack, i));
      const md5 = createHash('md5').update(bytes).digest('base64');
      if (!(await object.exists())[0]) {
        await object.save(bytes, { resumable:false, validation:'crc32c', preconditionOpts:{ifGenerationMatch:0},
          metadata:{contentType:'video/mp4',cacheControl:'private, no-store'} });
      }
      assert.equal((await object.getMetadata())[0].md5Hash, md5);
      pack.frames[i] = Number(s.nb_frames);
      assert(pack.frames[i] > 1);
      console.log(i,pack.frames.filter(Boolean).length);
    }
    if (!found) await sleep(5000);
  }
  assert(completeAnimation(pack, counts));
  await db.runTransaction(async tx => {
    assert.equal(await check(tx), revision);
    tx.update(ref,{ animationPack:pack, revision:revision+1, updatedAt:Date.now() });
  });
  console.log('Attached', pack.frames.length);
}
main().catch(error => { console.error(error.message.slice(0,300)); process.exitCode=1; });
