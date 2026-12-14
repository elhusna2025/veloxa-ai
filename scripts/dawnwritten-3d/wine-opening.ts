// Regenerate with node --import tsx scripts/dawnwritten-3d/wine-opening.ts
// Georgia is required on the workstation only. The worker reads the encoded title.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import sharp from 'sharp';
import { documentaryStage, width, height } from '../../src/lib/server/documentary-stage';

const dir = 'src/lib/server/dawnwritten';
const gold = '#ffd088',
  cream = '#fff3dc';
async function ink(text: string, y: number, start: number, size: number, type: string, color: string) {
  const fontfile = type.startsWith('Georgia')
    ? join(process.env.GEORGIA_DIR || '/System/Library/Fonts/Supplemental', type + '.ttf')
    : join('src/lib/server/fonts/inter', type.replace(' ', '-') + '.ttf');
  const { data, info } = await sharp({
    text: {
      text: '<span foreground="' + color + '">' + text + '</span>',
      font: type + ' ' + size,
      fontfile,
      rgba: true,
    },
  })
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width > 585) throw Error('Title out of bounds: ' + text + ' ' + info.width);
  return (frame: number, pixels: Buffer) => {
    const u = Math.min(1, Math.max(0, (frame - start) / 14));
    const alpha = u * u * (3 - 2 * u);
    const top = y + Math.round(10 * (1 - alpha));
    for (let j = 0; j < info.height; j++)
      for (let i = 0; i < info.width; i++) {
        const k = (j * info.width + i) * 4,
          p = ((j + top) * width + 86 + i) * 3;
        const a = (alpha * data[k + 3]) / 255;
        for (let c = 0; c < 3; c++) pixels[p + c] = Math.round((1 - a) * pixels[p + c] + a * data[k + c]);
      }
  };
}

async function main() {
  let dx = 0,
    dy = 0;
  const draw = await documentaryStage(
    { start: 0, end: 150, motif: 'wine', lens: 0, seed: 2010, emphasis: 'title', words: '' },
    {
      props: [
        { motif: 'wine', x: -0.68, z: -0.93, scale: 1.08, solo: true },
        { motif: 'wine', x: 0.33, z: -1.48, scale: 0.91, solo: true },
        { motif: 'auction', x: 0.52, z: 0.57, scale: 0.56 },
      ],
      camera: (u) => ({
        cx: 905 + dx,
        cy: 355 + dy,
        camY: 1.43,
        yaw: -0.18 + 0.32 * u,
        pitch: 0.23 - 0.085 * u,
        focal: 1610 + 175 * u,
      }),
    },
  );
  const layers = await Promise.all([
    ink('D A W N W R I T T E N', 100, 0, 19, 'Inter ExtraBold', gold),
    ink('Two Dollars', 204, 1, 91, 'Georgia', cream),
    ink('a Case', 298, 9, 105, 'Georgia Italic', gold),
    ink('VIRGINIA    /    DECEMBER 2010', 457, 13, 21, 'Inter ExtraBold', cream),
    ink('Based on a true story', 541, 16, 28, 'Georgia', cream),
    ink('AI-assisted 3D reenactment  ·  AI narration', 585, 16, 20, 'Inter Medium', '#e0d3c4'),
  ]);
  function render(f: number) {
    // Four subpixel samples keep the foil and curved edges stable in motion.
    const sum = new Uint16Array(width * height * 3);
    const pixels = Buffer.alloc(sum.length);
    for ([dx, dy] of [
      [-0.375, 0.125],
      [0.125, 0.375],
      [0.375, -0.125],
      [-0.125, -0.375],
    ]) {
      const sample = draw(f);
      for (let i = 0; i < sum.length; i++) sum[i] += sample[i];
    }
    for (let i = 0; i < sum.length; i++) pixels[i] = (sum[i] + 2) >> 2;
    for (let x = 0; x < 700; x++) {
      const a = 0.085 + 0.915 * Math.min(1, (x / 700) ** 3);
      for (let p = x * 3; p < pixels.length; p += width * 3) {
        for (let c = 0; c < 3; c++) pixels[p + c] = Math.round(a * pixels[p + c] + (1 - a) * [11, 14, 24][c]);
      }
    }
    for (const ink of layers) ink(f, pixels);
    const end = 86 + Math.round(373 * Math.min(1, f / 30));
    for (let y = -4; y <= 4; y++)
      for (let x = 86; x <= end + 4; x++) {
        const p = ((y + 430) * width + x) * 3;
        if ((x - end) ** 2 + y * y <= 16) pixels.set([255, 207, 130], p);
        else if (y === 0) pixels.set([195, 140, 78], p);
      }
    return pixels;
  }
  if (process.argv[2] === '--proof') {
    for (const i of [35, 126])
      await sharp(render(i), { raw: { width, height, channels: 3 } })
        .png()
        .toFile('/tmp/wine-' + i + '.png');
    return;
  }
  const encoder = spawn(
    ffmpeg.path,
    [
      '-v',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-s',
      '1280x720',
      '-framerate',
      '25',
      '-i',
      'pipe:0',
      '-vf',
      'setsar=1,fade=t=in:s=0:n=8,fade=t=out:s=139:n=10',
      '-frames:v',
      '150',
      '-an',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-preset',
      'medium',
      '-crf',
      '16',
      '-threads',
      '3',
      '-r',
      '25',
      '-g',
      '50',
      '-bf',
      '0',
      '-muxdelay',
      '0',
      '-mpegts_copyts',
      '1',
      '-f',
      'mpegts',
      join(dir, 'wine-auction.mpegts'),
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  async function* frames() {
    for (let f = 0; f < 150; f++) yield Buffer.from(render(f));
  }
  const [[status]] = await Promise.all([once(encoder, 'close'), pipeline(frames(), encoder.stdin)]);
  if (status !== 0) throw Error('Encoder exited with status ' + status);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
