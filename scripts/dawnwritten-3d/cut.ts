/** Non-destructive local cut. No credentials, cloud writes, or synthesis. */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { strict as assert } from 'node:assert';
import { Readable } from 'node:stream';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import ffprobe from 'ffprobe-static';
import { renderYouTubeScene, remuxYouTubeVideo } from '../../src/lib/server/youtube-production-renderer';
import { mix, take, type Cue } from './sound';

const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const probe = (file: string) => JSON.parse(execFileSync(ffprobe.path, [
  '-v','error','-show_streams','-of','json',file
], { encoding:'utf8' })).streams;
type Direction = Cue & { action: string; beat: string; delivery: string; voiceHash: string };

async function cut(root: string, dir: string) {
  const script = await readFile(join(root,'scenes.json'));
  const lines: string[] = JSON.parse(script.toString()).flatMap((b: { scenes: string[] }) => b.scenes);
  const review = JSON.parse(await readFile(join(root,'review.json'),'utf8'));
  const cues: Direction[] = JSON.parse(await readFile(join(root,'direction.json'),'utf8'));
  assert(review.version === 1 && review.script === digest(script), 'Unreviewed script');
  assert(lines.length && lines.length === cues.length && lines.length === review.clips.length);
  const seen = new Set<string>();
  const shots = [];
  let total = 0;
  // Validate the entire editorial plan before encoding any shot.
  for (const [i, line] of lines.entries()) {
    const cue = cues[i];
    assert(cue.action === review.actions[i] && cue.beat.trim() && cue.delivery.trim(), 'Missing direction at '+(i+1));
    const key = line.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    assert(key && !seen.has(key), 'Review repeated narration at '+(i+1));
    seen.add(key);
    const file = join(root,'pack',i+'.mp4');
    assert.equal(digest(await readFile(file)),review.clips[i]);
    const [stream] = probe(file);
    const recording = await readFile(join(root,'voice',i+'.pcm'));
    assert.equal(digest(recording),cue.voiceHash,'Changed recording at '+(i+1));
    const { frames, seconds } = take(recording,cue);
    const wpm = Math.round(line.trim().split(/\s+/).length*60/seconds);
    const sourceFrames = Number(stream.nb_frames);
    shots.push({ action:cue.action, beat:cue.beat, delivery:cue.delivery,
      start:total/25, frames, sourceFrames, wpm, reviewPace:wpm<105 || wpm>205 });
    total += frames;
  }
  await mkdir(dir);
  let previousFrame: Buffer | undefined;
  let startFrame = 0;
  for (const [i, shot] of shots.entries()) {
    const { frames, sourceFrames } = shot;
    const recording = await readFile(join(root,'voice',i+'.pcm'));
    const animation = await readFile(join(root,'pack',i+'.mp4'));
    assert.equal(digest(recording),cues[i].voiceHash);
    assert.equal(digest(animation),review.clips[i]);
    const { voice } = take(recording,cues[i]);
    const result = await renderYouTubeScene({ animation, sourceFrames, pcm:voice, frames,
      previousFrame, index:i, kind:'video', startFrame, caption:lines[i], followsOpening:i===0 });
    assert(result.audio.equals(voice));
    await writeFile(join(dir,i+'.ts'),result.ts);
    await writeFile(join(dir,i+'.pcm'),mix(voice,cues[i],i));
    previousFrame = result.last;
    startFrame += frames;
    console.log('Scene',i+1,frames,'frames');
  }
  const parts = (ext: string) => Readable.from((async function* () {
    for (let i=0; i<lines.length; i++) yield* createReadStream(join(dir,i+ext));
  })());
  const tmp = join(dir,'pending.mp4');
  await remuxYouTubeVideo(parts('.ts'),parts('.pcm'),createWriteStream(tmp),total);
  const streams = probe(tmp);
  assert.equal(streams.length,2);
  for (const type of ['video','audio']) {
    const s = streams.find((v: {codec_type:string})=>v.codec_type===type);
    assert(Math.abs(Number(s.duration)-total/25)<.08, 'Unexpected '+type+' duration');
  }
  const measure = spawnSync(ffmpeg.path,['-hide_banner','-nostats','-xerror','-threads','2','-i',tmp,
    '-af','ebur128=peak=true:framelog=verbose','-f','null','-'],{encoding:'utf8'});
  assert.equal(measure.status,0,measure.stderr?.slice(-400));
  const lufs = Number(measure.stderr.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]);
  const peak = Number(measure.stderr.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]);
  await writeFile(join(dir,'review-cut.json'),JSON.stringify({seconds:total/25,lufs,peak,shots},null,2));
  assert(lufs>=-20 && lufs<=-12 && peak<=-.5,'Check loudness and peak in review-cut.json');
  await rename(tmp,join(dir,'Dawnwritten.mp4'));
}

cut(process.argv[2],process.argv[3]).catch(e=>{ console.error(e.message); process.exitCode=1; });
