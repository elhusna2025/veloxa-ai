import sharp from 'sharp';
import { join } from 'node:path';
import type { DirectedShot } from '../documentary-direction';
import type { Insert } from '../documentary-coverage';
import { camera, type Camera, type V } from './documentary-camera';
import { bottle, book, crate, papers } from './documentary-company';
import { width, height } from './documentary-stage';

const { PI, sin, cos, min, max } = Math;
const gold = 0xe6af61,
  ivory = 0xffe6bd,
  navy = 0x17293b,
  red = 0x9b3645,
  teal = 0x286c67,
  wood = 0x683729;
const clamp = (t: number) => max(0, min(1, t));
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const tau = 2 * PI;

// Soft pools of light behind a real depth-buffered tabletop. The camera moves
// through the set independently of the lower third and the narration captions.
function backdrop(warm: boolean) {
  const sky = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const k = 3 * (y * width + x),
        glow = Math.exp(-(((x - 897) / 476) ** 2 + ((y - 294) / 351) ** 2));
      sky[k] = 11 + (warm ? 128 : 17) * glow;
      sky[k + 1] = 19 + (warm ? 49 : 79) * glow;
      sky[k + 2] = 31 + (warm ? 21 : 82) * glow;
    }
  for (let i = 0; i < 28; i++) {
    const cx = Math.round(720 + sin(i * 167) * 524),
      cy = Math.round(196 + 170 * cos(i * 95)),
      r = 6 + Math.round(26 * sin(i * 12) ** 2);
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || x >= width || y < 0 || y >= height) continue;
        const value = clamp((r - Math.hypot(y - cy, x - cx)) / 6) * (12 + 27 * sin(i) ** 2);
        const k = 3 * (y * width + x);
        sky[k] += value;
        sky[k + 1] += value * 0.78;
        sky[k + 2] += value * 0.44;
      }
  }
  return sky;
}
async function typography(insert: Insert) {
  if (!insert.title || !insert.value) return;
  const layers = await Promise.all(
    [insert.title, insert.value, insert.note ?? ''].map(async (text, i) => {
      if (!text) return;
      const { data, info } = await sharp({
        text: {
          text,
          font: 'Inter ExtraBold ' + [26, 99, 43][i],
          fontfile: join(process.cwd(), 'src/lib/server/fonts/inter/Inter-ExtraBold.ttf'),
          rgba: true,
        },
      })
        .resize({ width: 505, height: [32, 106, 49][i], fit: 'inside', withoutEnlargement: true })
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { data, info };
    }),
  );
  return (pixels: Buffer, t: number) => {
    for (let i = 0; i < 3; i++) {
      const layer = layers[i];
      if (!layer) continue;
      const { info, data } = layer;
      const alpha = ease(
        (t - (i === 2 && insert.kind === 'price' ? 0.48 : insert.kind === 'ledger' && i === 2 ? 0.064 : i * 0.064)) * 6,
      );
      const color = i === 1 ? [255, 246, 224] : [255, 199, 121];
      const top = [190, 275, 405][i] + Math.round(14 * (1 - alpha));
      for (let y = 0; y < info.height; y++)
        for (let x = 0; x < info.width; x++) {
          const a = (alpha * data[(y * info.width + x) * 4 + 3]) / 255,
            p = ((top + y) * width + 82 + x) * 3;
          for (let c = 0; c < 3; c++) pixels[p + c] = pixels[p + c] * (1 - a) + a * color[c];
        }
    }
    for (let y = 236; y < 239; y++)
      for (let x = 82; x < 82 + 396 * ease(t * 3); x++) {
        const i = (y * width + x) * 3;
        pixels[i] = 230;
        pixels[i + 1] = 175;
        pixels[i + 2] = 97;
      }
  };
}
function circle(g: Camera, x: number, y: number, z: number, r: number, size: number, col: number) {
  const p = (a: number): V => [x + r * cos(a), y, z + r * sin(a)];
  for (let i = 0; i < 36; i++) g.rod(p((tau * i) / 36), p((tau * (i + 1)) / 36), size, col, size, 6);
}

// A stem, the rim, reflected edges and a liquid surface. The lip travels between
// glasses while the stream is off. Fill volume is proportional to elapsed pour.
function glasses(g: Camera, t: number) {
  const { rod, ball } = g;
  for (const [i, x] of [-0.39, 0.39].entries()) {
    const phase = t - i * 0.39,
      amount = ease((phase - 0.16) / 0.263);
    rod([x, 0, 0], [x, 0.031, 0], 0.184, ivory, 0.073, 36);
    rod([x, 0.03, 0], [x, 0.35, 0], 0.016, ivory, 0.017);
    rod([x, 0.35, 0], [x, 0.397, 0], 0.022, 0xefbd91, 0.104, 24);
    circle(g, x, 0.801, 0, 0.182, 0.006, ivory);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 16; j++) {
        const p = (n: number): V => [x + side * (0.104 + 0.078 * n + 0.077 * sin(PI * n)), 0.397 + 0.404 * n, 0.008];
        rod(p(j / 16), p((j + 1) / 16), 0.006, side > 0 ? 0xe9af7a : 0xfff9ec, 0.006, 6);
      }
      ball(x + side * 0.196, 0.633, 0.121, 0.006, 0.08, 0.007, ivory, 10);
    }
    if (amount > 0) {
      const h = 0.397 + 0.237 * amount ** 0.68;
      for (let n = 0; n < 10; n++) {
        const p = (j: number) => 0.397 + ((h - 0.397) * j) / 10;
        const r = (j: number) => 0.103 + 0.078 * ((p(j) - 0.397) / 0.404) + 0.076 * sin((PI * (p(j) - 0.397)) / 0.404);
        rod([x, p(n), 0], [x, p(n + 1), 0], r(n), n === 9 ? 0xf88b76 : 0xc14a52, r(n + 1), 32);
      }
      if (phase < 0.46) circle(g, x, h + 0.002, 0, 0.026 + 0.042 * (1 + sin(phase * 79)), 0.003, 0xffb185);
    }
  }
  const x = -0.39 + 0.78 * ease((t - 0.4) / 0.14);
  const phase = t < 0.51 ? t : t - 0.39;
  const tilt = ease((phase - 0.052) / 0.094) * (1 - ease((phase - 0.389) / 0.08));
  const lip: V = [x + 0.053, 1.002 + 0.19 * (1 - tilt) + 0.87 * (1 - ease(t / 0.115) + ease((t - 0.866) / 0.134)), 0];
  const angle = -0.27 + 0.72 * tilt;
  const end = (length: number): V => [lip[0] + length * cos(angle), lip[1] + length * sin(angle), 0];
  for (const [start, stop, r, q, col] of [
    [0, 0.05, 0.061, 0.061, gold],
    [0.05, 0.38, 0.052, 0.052, 0x16483d],
    [0.38, 0.53, 0.052, 0.159, 0x16483d],
    [0.53, 1.42, 0.16, 0.16, 0x163f38],
    [0.69, 1.22, 0.161, 0.161, ivory],
    [0.69, 0.708, 0.164, 0.164, gold],
  ]) {
    rod(end(start), end(stop), r, col, q, 32);
  }
  if (phase >= 0.136 && phase < 0.423) {
    const lower = ease((phase - 0.136) / 0.034),
      upper = ease((phase - 0.388) / 0.035);
    const h = 0.397 + 0.237 * ease((phase - 0.16) / 0.263) ** 0.68;
    const p = (u: number): V => [
      x + 0.053 * (1 - u),
      1.002 - (1.002 - h + 0.015) * (0.27 * u + 0.73 * u * u),
      0.003 * sin(17 * u + phase * 44),
    ];
    for (let i = 0; i < 17; i++) {
      const u = upper + ((lower - upper) * i) / 17;
      if (lower > upper) rod(p(u), p(u + (lower - upper) / 17), 0.016 - 0.008 * u, 0xf87769, 0.015 - 0.008 * u, 8);
    }
  }
}
function blueprint(g: Camera, t: number, parcels: boolean) {
  const { box, rod, ball } = g;
  box(0, 0.014, 0, 3.8, 0.06, 2.67, 0x184357);
  for (let i = -9; i <= 9; i++) box(i * 0.197, 0.048, 0, 0.004, 0.004, 2.59, 0x7295a0);
  for (let i = -6; i <= 6; i++) box(0, 0.048, i * 0.2, 3.73, 0.004, 0.004, 0x7295a0);
  for (let i = 0; i < 4; i++) {
    const x = ((i % 2) - 0.5) * 1.64,
      z = i < 2 ? -0.56 : 0.56;
    const u = ease((t - i * 0.11) * 3);
    if (!u) continue;
    if (parcels) {
      box(x, 0.073, z, 1.53, 0.049, 1.02, [teal, 0x817548, 0x33545a, 0x8d5132][i]);
      for (let j = -2; j <= 2; j++) box(x + j * 0.27, 0.118, z, 0.106, 0.07, 0.82, 0x749460);
      for (const side of [-1, 1]) {
        box(x, 0.164, z + 0.513 * side, 1.55 * u, 0.015, 0.014, gold);
        box(x + 0.771 * side, 0.164, z, 0.015, 0.015, 1.03 * u, gold);
        rod(
          [x + 0.771 * side, 0.1, z + 0.51 * side],
          [x + 0.771 * side, 0.16 + 0.36 * u, z + 0.51 * side],
          0.017,
          ivory,
        );
        ball(x + 0.771 * side, 0.16 + 0.36 * u, z + 0.51 * side, 0.062, 0.062, 0.062, red);
      }
    } else {
      for (let j = 0; j < 3; j++)
        ball(x + (0.51 + j * 0.118) * (x < 0 ? -1 : 1), 0.117, z + 0.11 * j, 0.103, 0.163 * u, 0.097, teal);
    }
  }
  if (!parcels) {
    const u = ease((t - 0.08) * 2.9),
      roof = ease((t - 0.38) * 3);
    box(0, 0.095, 0, 2.145, 0.103, 1.282, ivory);
    if (u > 0) {
      box(0, 0.154 + 0.356 * u, 0, 1.94, 0.712 * u, 1.075, 0xe7be83);
      for (let i = -2; i <= 2; i++)
        box(0.368 * i, 0.146 + u * 0.333, 0.546, i ? 0.201 : 0.239, (i ? 0.34 : 0.648) * u, 0.028, navy);
      if (roof > 0)
        for (let i = 0; i < 14; i++)
          box(
            0,
            0.869 + 0.021 * i + 0.4 * (1 - roof),
            0,
            (2.148 - i * 0.056) * roof,
            0.024,
            (1.29 - i * 0.081) * roof,
            0x913833,
          );
    }
  }
}
function antique(g: Camera, t: number) {
  const { rod, box } = g;
  for (const x of [-0.862, 0.862])
    for (const z of [-0.392, 0.392]) {
      rod([x, 0, z], [x, 0.72, z], 0.035, wood, 0.084, 20);
      for (const y of [0.045, 0.54, 0.632]) rod([x, y, z], [x, y + 0.044, z], 0.083, gold, 0.076, 20);
    }
  box(0, 0.739, 0, 1.926, 0.171, 0.938, wood);
  box(0, 0.833, 0, 2.018, 0.033, 1.05, gold);
  box(0, 0.9, 0, 2.108, 0.11, 1.132, ivory);
  for (let i = -5; i <= 5; i++) box(0.155 * i, 0.738, 0.476, 0.082, 0.078, 0.021, gold);
  const z = 0.576 + 0.043 * sin(t * 8);
  rod([0.66, 0.919, 0.432], [0.66, 0.621, z], 0.005, ivory);
  box(0.66, 0.528, z, 0.187, 0.24, 0.009, 0xf7d294, 0, 0.14 * sin(t * 8));
  for (let j = -2; j <= 2; j++) box(0.66 + j * 0.024, 0.526, z + 0.014, 0.011, 0.095, 0.005, navy);
}
function exhibit(g: Camera, insert: Insert, t: number) {
  const { box, rod, ball } = g;
  switch (insert.kind) {
    case 'pour':
      return glasses(g, t);
    case 'model':
    case 'parcels':
      return blueprint(g, t, insert.kind === 'parcels');
    case 'lot':
      return antique(g, t);
    case 'clock': {
      rod([0, 0.741, -0.089], [0, 0.741, 0.089], 0.741, wood, 0.741, 40);
      rod([0, 0.741, 0.089], [0, 0.741, 0.128], 0.703, gold, 0.703, 40);
      rod([0, 0.741, 0.128], [0, 0.741, 0.14], 0.666, navy, 0.666, 40);
      const hand = (angle: number, from: number, to: number, r: number, col: number, z: number) => {
        const p = (d: number): V => [d * sin(angle), 0.741 + d * cos(angle), z];
        rod(p(from), p(to), r, col, r, 8);
      };
      for (let j = 0; j < 60; j++) hand((j * tau) / 60, j % 5 ? 0.61 : 0.56, 0.642, j % 5 ? 0.005 : 0.017, gold, 0.146);
      hand((Number(insert.value) * PI) / 6, 0, 0.358, 0.021, ivory, 0.169);
      hand(0.01, 0, 0.517, 0.014, ivory, 0.176);
      hand(2.74 + (Math.floor(t * 8) * tau) / 60, -0.092, 0.575, 0.008, red, 0.197);
      ball(0, 0.741, 0.213, 0.042, 0.042, 0.017, gold);
      return;
    }
    case 'mail': {
      const y = 0.051 + 0.355 * (1 - ease(t * 3));
      box(0, y, 0, 1.95, 0.089, 1.102, ivory);
      for (const d of [-1, 1]) rod([0.971 * d, y + 0.05, -0.54], [0, y + 0.05, 0.175], 0.009, wood);
      for (let i = 0; i < 20; i++)
        ball(0.137 * cos((tau * i) / 20), y + 0.068, 0.13 + 0.135 * sin((tau * i) / 20), 0.058, 0.035, 0.061, red);
      rod([0, y + 0.051, 0.13], [0, y + 0.114, 0.13], 0.151, red, 0.151, 32);
      circle(g, 0, y + 0.122, 0.13, 0.117, 0.008, gold);
      for (let i = -1; i <= 1; i++) box(i * 0.04, y + 0.122, 0.136, 0.018, 0.009, i ? 0.087 : 0.131, gold);
      const up = 0.31 * (1 - ease((t - 0.2) * 3)) + 0.86 * ease((t - 0.56) * 3);
      rod([0, y + 0.132 + up, 0.13], [0, y + 0.222 + up, 0.13], 0.167, gold, 0.167, 28);
      rod([0, y + 0.222 + up, 0.13], [0, y + 0.573 + up, 0.13], 0.106, wood, 0.047);
      ball(0, y + 0.642 + up, 0.13, 0.121, 0.131, 0.119, wood);
      return;
    }
    case 'stock':
    case 'cases': {
      for (let i = 0; i < 9; i++) {
        const row = Math.floor(i / 3),
          col = i % 3;
        const x = (col - 1) * 0.529;
        const z = insert.kind === 'stock' && row === 2 ? 0.683 * ease((t - 0.288 - col * 0.063) * 3) : 0;
        const y =
          0.166 + 0.331 * row + 0.531 * (1 - ease(t * 4 - i * 0.081)) - (row === 2 ? 0.662 * ease((z - 0.42) * 4) : 0);
        crate(g, x, y, z, 0.748);
      }
      return;
    }
    case 'menu': {
      book(g, 0, 0.096, 0, 0x652136, 2.15);
      rod([0, 0.211, 0], [0, 0.234, 0], 0.151, gold, 0.151, 32);
      rod([0, 0.235, 0], [0, 0.242, 0], 0.128, red, 0.128, 32);
      bottle(g, 0.177, 0.214, -0.156, 1.72);
      for (let i = -1; i <= 1; i++) ball(-0.28 + i * 0.067, 0.265, 0.209, 0.056, 0.055, 0.059, 0x8c3b63);
      return;
    }
    case 'ledger': {
      book(g, 0, 0.127, 0, teal, 2.48);
      papers(g, 0, 0.279, 0.011);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 4 + i * 4; j++) {
          const h = 0.285 + 0.032 * j + 0.47 * (1 - ease(t * 3 - 0.07 * j - i * 0.25));
          rod([0.35, h, 0.276 - 0.231 * i], [0.35, h + 0.028, 0.276 - 0.231 * i], 0.097, gold, 0.097, 24);
        }
      rod([-0.376, 0.296, 0.344], [-0.251, 0.3, -0.326], 0.018, navy);
      return;
    }
    case 'price': {
      const v = ease((t - 0.42) * 3.5);
      for (let i = 0; i < 2; i++) {
        const x = i ? 0.263 : -0.263,
          h = i ? 1.296 * (insert.ratio ?? 0.5) * v : 1.296;
        box(x, 0.052, 0, 0.446, 0.094, 0.427, gold);
        if (h > 0) box(x, 0.101 + h / 2, 0, 0.419, h, 0.403, i ? teal : red);
        box(x, 0.116 + h, 0, 0.442, 0.03, 0.426, ivory);
      }
    }
  }
}
export async function insertCamera(shot: DirectedShot, insert: Insert, proof = false) {
  const warm = ['mail', 'lot', 'menu', 'pour', 'clock'].includes(insert.kind);
  const g = camera([], backdrop(warm)),
    type = await typography(insert);
  const target: Record<Insert['kind'], [number, number, number]> = {
    pour: [0.59, 1.94, 0.104],
    menu: [0.513, 2.4, 0.28],
    price: [0.692, 2.88, 0.31],
    stock: [0.528, 2.94, 0.19],
    cases: [0.53, 2.79, 0.14],
    lot: [0.534, 2.65, 0.273],
    clock: [0.731, 2.82, 0.065],
    ledger: [0.302, 2.27, 0.856],
    model: [0.42, 4.7, 0.644],
    parcels: [0.15, 4.9, 1.071],
    mail: [0.172, 2.804, 1.054],
  };
  return (frame: number) => {
    const t = (frame - shot.start) / max(1, shot.end - shot.start - 1),
      p = ease(t) - 0.5;
    const [level, radius, tilt] = target[insert.kind];
    const angled = insert.kind === 'pour' || insert.kind === 'clock';
    const a =
      insert.kind === 'ledger' && insert.note
        ? -0.4 + 0.42 * p
        : angled
          ? 0.164 * p
          : (shot.lens === 3 ? -1 : 1) * (0.304 + p * 0.59);
    const shift = type ? radius * 0.243 : 0;
    g.begin([-shift * cos(a), level, shift * sin(a)], radius, a, tilt + (angled ? 0 : 0.151 * p), 1080 + 135 * p);
    for (let j = -6; j <= 3; j++) {
      const z = j * 0.416;
      g.box(0, -0.057, z, 8, 0.112, 0.417, warm ? (j % 2 ? 0x80412e : 0x763e2d) : 0x153142);
      g.box(0, -0.001, z - 0.201, 8, 0.001, 0.004, navy);
    }
    g.defocus(4);
    exhibit(g, insert, t);
    const image = g.finish(warm ? 12 : 1);
    if (!proof) type?.(image, t);
    return image;
  };
}
