import path from 'node:path';
import sharp from 'sharp';
import type { AnimatedReelsStyle } from '../reels-style';
import type { ReelsObject } from './reels-style';

const artwork = {
  city: { video: 'motion/streets', sky: '#d4fff4', ink: '#083658', accent: '#00726b' },
  dawn: { video: 'dawn', sky: '#191c39', ink: '#fffaf0', accent: '#ffd486' },
  pop: { video: 'motion/stage', sky: '#fff1dd', ink: '#24104e', accent: '#5724bc' },
};
const W = 720,
  H = 1280;

// The layout engine may shift copy after inspecting a photo. Measure the final
// transparency masks, not the originally requested text rectangles.
async function layout(overlay: string, fixed: string | undefined, style: AnimatedReelsStyle, output: string) {
  const { sky, ink, accent } = artwork[style];
  const alpha = await sharp(overlay).extractChannel('alpha').toColourspace('b-w').raw().toBuffer();
  const occupied = new Uint8Array(H);
  const side = new Uint8Array(H);
  const scan = (mask: Buffer, original = false) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (mask[y * W + x] < 10) continue;
        if (!original || (y >= 680 && y < 860)) occupied[y] = 1;
        if (x > 437 && x < 615) side[y] = 1;
      }
  };
  scan(alpha);
  if (fixed) scan(await sharp(fixed).extractChannel('alpha').toColourspace('b-w').raw().toBuffer(), true);
  let top = 416,
    bottom = 1086;
  for (let y = 0; y < 692; y++) if (occupied[y]) top = y + 1;
  for (let y = 854; y < 1086; y++)
    if (occupied[y]) {
      bottom = y;
      break;
    }
  const hasScreen = occupied.slice(692, 854).includes(1);
  const space = bottom - top;
  const size = hasScreen ? 0 : Math.min(440, Math.max(0, space - 26));
  const corner = [944, 807, 715, 626, 1020].find((y) => !side.slice(y - 18, y + 156).includes(1));
  // Reuse the exact verified glyph shapes on the illustrated surface. No user
  // text enters the SVG or filter expression.
  const layer = await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">
 <defs><linearGradient id="sky" x2="0%" y2="100%">
 <stop offset="0" stop-color="${sky}"/><stop offset="${top / H}" stop-color="${sky}"/>
 <stop offset="${(top + space * 0.36) / H}" stop-color="${sky}" stop-opacity="0"/>
 <stop offset="${(bottom - space * 0.33) / H}" stop-color="${sky}" stop-opacity="0"/>
 <stop offset="${bottom < 1086 ? bottom / H : 1}" stop-color="${sky}" stop-opacity="${bottom < 1086 ? 1 : 0}"/>
 </linearGradient></defs><rect width="720" height="1280" fill="url(#sky)"/></svg>`),
  )
    .ensureAlpha()
    .raw()
    .toBuffer();
  const rgb = (hex: string) => Buffer.from(hex.slice(1), 'hex');
  const primary = rgb(ink),
    secondary = rgb(accent);
  for (let i = 0; i < alpha.length; i++) {
    if (!alpha[i]) continue;
    const color = i > W * 235 && i < W * 481 ? secondary : primary;
    for (let k = 0; k < 3; k++)
      layer[4 * i + k] = Math.round((layer[4 * i + k] * (255 - alpha[i]) + color[k] * alpha[i]) / 255);
    layer[4 * i + 3] = 255;
  }
  await sharp(layer, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toFile(output);
  return { size: Math.floor(size / 2) * 2, center: Math.round((top + bottom) / 2), corner };
}

// Each sprite movie contains RGB and a monochrome matte side by side. This
// survives deployment on the bundled FFmpeg without a WebGL runtime or VP9.
export async function animateReelsScene(options: {
  style: AnimatedReelsStyle;
  object: ReelsObject;
  scene: number;
  directory: string;
  fixed?: string;
  inputs: string[];
  filters: string[];
  output: string;
  body: number;
  video: boolean;
}) {
  const { style, object, scene, directory, fixed, inputs, filters, output, body, video } = options;
  const label = path.join(directory, 'illustration' + scene + '.png');
  const { size, center, corner } = await layout(inputs[1], fixed, style, label);
  const base = path.join(process.cwd(), 'public', 'reels');
  const beat = Math.max(6, Math.min(video ? 46 : 85, Math.round(body * (video ? 0.27 : 0.46))));
  const ramp = Math.min(11, Math.floor(beat / 2));
  const closes = scene % 2 === 1;
  const reveal = closes
    ? `fade=t=in:s=0:n=${ramp - 1}:alpha=1,setpts=PTS+${body - beat}/25/TB`
    : `fade=t=out:s=${beat - ramp}:n=${ramp - 1}:alpha=1`;
  const look = style === 'pop' ? `hue=h=${[0, 40, 168, -63][scene]},` : scene % 2 ? 'hflip,' : '';
  const travel = style === 'city' ? '20*sin(2.8*t)' : style === 'dawn' ? '10*sin(1.5*t)' : '12*sin(4*t)';
  inputs.push(
    path.join(base, artwork[style].video + '.mp4'),
    label,
    path.join(base, 'motion', object + '.mp4'),
  );
  const large = size >= 146;
  const small = corner !== undefined;
  const props = Number(large) + Number(small);
  filters.push(
    `[2:v]setpts=(PTS-STARTPTS)*${beat}/50,fps=25,${look}setsar=1[art]`,
    '[art][3:v]overlay=format=yuv420[plate]',
  );
  if (props) {
    filters.push(
      '[4:v]split[color][alpha]',
      '[color]crop=400:400:0:0[rgb]',
      '[alpha]crop=400:400:400:0,format=gray[matte]',
      `[rgb][matte]alphamerge,format=yuva420p,loop=loop=-1:size=48:start=0,trim=end_frame=${body},settb=1/25,setpts=N${props === 2 ? ',split[hero][badge]' : large ? '[hero]' : '[badge]'}`,
    );
  }
  if (large)
    filters.push(
      `[hero]scale=${size}:${size}[big]`,
      `[plate][big]overlay=x='(W-w)/2-14+${travel}':y='${center}-h/2+10*sin(3*t)+110*pow(max(0,1-t*2.4),3)':shortest=1[illustration]`,
    );
  // Keep the full product shot (including paid clips) visible for most of each
  // beat. A small animated object continues in clear space on the live shot.
  if (small)
    filters.push(
      '[badge]scale=116:116[small]',
      `[product][small]overlay=x='475+8*cos(t*3)':y='${corner}+12*sin(t*3)':eof_action=pass[branded]`,
    );
  filters.push(
    `[${large ? 'illustration' : 'plate'}]format=yuva420p,${reveal}[reveal]`,
    `[${small ? 'branded' : 'product'}][reveal]overlay=format=yuv420:eof_action=pass:repeatlast=0[${output}]`,
  );
}
