import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { z } from 'zod';
import { filmProfiles, type FilmProfile } from './dawnwritten-profile';
import { resolveYouTubeProbe } from './youtube-ffprobe';

export { dawnwrittenChannelId } from '../dawnwritten-story';
export const shortPlan = z.object({
  profile: z.enum(['classic', 'kopiSore']).optional(),
  title: z.string().trim().min(8).max(100),
  description: z.string().trim().min(1).max(4000),
  seconds: z.number().int().min(1).max(60),
  gainDb: z.number().min(-12).max(0),
  shots: z.array(z.object({ at: z.number().nonnegative(), label: z.string().trim().min(1).max(100) }).strict()).min(1).max(60),
}).strict().refine(({ shots, seconds }) => shots[0]?.at === 0 && shots.every(({ at }, i) =>
  at < seconds && (!i || at > shots[i - 1].at)), 'Urutan waktu adegan tidak valid.');
export type ShortTracks = { picture: string; score: string; gainDb: number; profile?: FilmProfile };
export const digestTrack = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const exec = promisify(execFile);

async function inspect(path: string) {
  const { stdout } = await exec(await resolveYouTubeProbe(), ['-v', 'error', '-show_streams', '-of', 'json', path], { timeout: 15000 });
  return JSON.parse(stdout).streams as Array<Record<string, string | number>>;
}

// The production ffprobe build only demuxes MOV and Matroska. The local
// synthesizer writes a canonical PCM WAV with no extension or metadata chunks.
export function validShortScore(data: Buffer, seconds: number) {
  if (data.length < 44 || data.toString('latin1', 0, 4) !== 'RIFF' ||
      data.toString('latin1', 8, 16) !== 'WAVEfmt ' || data.toString('latin1', 36, 40) !== 'data') return false;
  const rate = data.readUInt32LE(24);
  return (rate === 44100 || rate === 48000) && data.readUInt32LE(4) === data.length - 8 &&
    data.readUInt32LE(16) === 16 && data.readUInt16LE(20) === 1 && data.readUInt16LE(22) === 2 &&
    data.readUInt32LE(28) === rate * 4 && data.readUInt16LE(32) === 4 && data.readUInt16LE(34) === 16 &&
    data.readUInt32LE(40) === data.length - 44 && data.length - 44 === seconds * rate * 4;
}

// Preserve the approved edit, including the closing fade. Never stretch sound to fit.
export async function mixShort(picture: Buffer, score: Buffer, tracks: ShortTracks, seconds: number) {
  if (digestTrack(picture) !== tracks.picture || digestTrack(score) !== tracks.score ||
      !Number.isInteger(seconds) || seconds < 1 || seconds > 60 ||
      !Number.isFinite(tracks.gainDb) || tracks.gainDb < -12 || tracks.gainDb > 0) throw new Error('Paket film tidak sesuai.');
  const dir = await mkdtemp(join(tmpdir(), 'dw-short-'));
  try {
    const video = join(dir, 'picture.mp4'), audio = join(dir, 'score.wav'), final = join(dir, 'final.mp4');
    await Promise.all([writeFile(video, picture), writeFile(audio, score)]);
    const v = await inspect(video);
    const {fps,outputWidth,outputHeight} = filmProfiles[tracks.profile ?? 'classic'];
    const validVideo = (s: typeof v[number]) => s?.codec_name === 'h264' && s.width === outputWidth && s.height === outputHeight &&
      s.avg_frame_rate === fps + '/1' && Number(s.nb_frames) === seconds * fps && Number(s.start_time) === 0 && Number(s.duration) === seconds;
    if (v.length !== 1 || !validVideo(v[0]) || !validShortScore(score, seconds))
      throw new Error('Periksa durasi dan format gambar atau musik.');
    await exec(ffmpeg.path, ['-nostdin', '-v', 'error', '-xerror', '-i', video, '-i', audio, '-map', '0:v:0', '-map', '1:a:0',
      '-c:v', 'copy', '-af', 'volume=' + tracks.gainDb + 'dB', '-ar', '48000', '-ac', '2', '-c:a', 'aac',
      '-b:a', '224k', '-movflags', '+faststart', final], { timeout: 60000 });
    const output = await inspect(final);
    if (output.length !== 2 || !validVideo(output[0]) || output[1].codec_name !== 'aac' ||
        output[1].channels !== 2 || Number(output[1].sample_rate) !== 48000 ||
        !(Math.abs(Number(output[1].duration) - seconds) < 0.04)) throw new Error('Hasil penggabungan film tidak lengkap.');
    return await readFile(final);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
