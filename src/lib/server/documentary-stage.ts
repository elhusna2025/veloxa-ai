// CPU rasterizer for the App Hosting worker. World Y points up, +Z faces the lens.
import { join } from 'node:path';
import sharp from 'sharp';
import type { Shot } from '../documentary-shots';

import { scenery, exterior } from './documentary-set';

type Point = [number, number, number];
export const width = 1280,
  height = 720;
const { floor, round, sin, cos, PI, min, max, sqrt, exp } = Math;
const brass = 0xe5ad5d,
  honey = 0xffda89,
  ivory = 0xf4deb6,
  oak = 0xae643c,
  mahogany = 0x672c26,
  teal = 0x227e7a,
  slate = 0x254353,
  dark = 0x142435,
  wine = 0xad3340,
  green = 0x47977a;
const ease = (x: number) => {
  const t = min(1, max(0, x));
  return t * t * (3 - 2 * t);
};
const tau = PI * 2;
// Title sequences can stage several props under one camera and shadow map.
type Layout = {
  props: { motif: Shot['motif']; x: number; z: number; scale: number; solo?: boolean }[];
  camera: (progress: number) => { yaw: number; pitch: number; focal: number; cx: number; cy: number; camY: number };
};
export async function documentaryStage(shot: Shot, layout?: Layout) {
  const bg = await scenery(shot);
  const outside = exterior(shot);
  const text = shot.emphasis && !layout
    ? await sharp({
        text: {
          text:
            '<span foreground="#ffeac3">' +
            shot.emphasis.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') +
            '</span>',
          font: 'Inter ExtraBold 66',
          fontfile: join(process.cwd(), 'src/lib/server/fonts/inter/Inter-ExtraBold.ttf'),
          width: 430,
          wrap: 'word-char',
          spacing: 6,
          rgba: true,
        },
      })
        .resize({ width: 430, height: 222, fit: 'inside', withoutEnlargement: true })
        .raw()
        .toBuffer({ resolveWithObject: true })
    : null;
  const pixels = Buffer.alloc(bg.length),
    depth = new Float32Array(width * height);
  // Light-space depth map and a repeating grain pattern fixed to world coordinates.
  const size = 512,
    shadow = new Float32Array(size * size),
    wood = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const wave = sin((tau * x) / 256) + sin((tau * (x + 2 * y)) / 256);
      wood[y * 256 + x] =
        sin((tau * 17 * y) / 256 + wave) * 4 +
        sin((tau * 39 * y) / 256 + wave * 2) * 3 +
        sin((tau * y) / 256 + wave) * 7;
    }
  let lightPass = false;
  const direction = shot.seed % 2 ? 1 : -1;
  let yaw = 0,
    pitch = 0,
    focal = 0,
    cx = 0,
    cy = 0,
    camX = 0,
    camY = 0;
  let prop: Layout['props'][number] | undefined;
  function project(x: number, y: number, z: number): Point {
    if (prop) {
      x = x * prop.scale + prop.x;
      y *= prop.scale;
      z = z * prop.scale + prop.z;
    }
    if (lightPass) return [256 + (x + 0.72 * y) * 62, 256 + (z - 0.36 * y) * 62, y + 1];
    const a = x * cos(yaw) + z * sin(yaw) - camX,
      b = z * cos(yaw) - x * sin(yaw),
      c = y - camY;
    const inv = 1 / (10 - b * cos(pitch) - c * sin(pitch));
    return [cx + a * focal * inv, cy - (c * cos(pitch) - b * sin(pitch)) * focal * inv, inv];
  }
  // Interpolate reciprocal depth at pixel centers. Shared edges use the same half-open rule.
  function triangle(a: Point, b: Point, c: Point, color: number, light: number) {
    if (a[1] > b[1]) [a, b] = [b, a];
    if (a[1] > c[1]) [a, c] = [c, a];
    if (b[1] > c[1]) [b, c] = [c, b];
    if (c[1] - a[1] < 0.0001) return;
    const w = lightPass ? size : width,
      h = lightPass ? size : height;
    const spec = max(0, light - 1) * (color === 0x113936 || color === mahogany ? 124 : 61);
    const r = min(255, (color >> 16) * light + spec),
      g = min(255, ((color >> 8) & 255) * light + spec * 0.77),
      bl = min(255, (color & 255) * (0.87 * light + 0.14) + spec * 0.5);
    for (let y = max(0, Math.ceil(a[1])); y < min(h, c[1]); y++) {
      const v = (y - a[1]) / (c[1] - a[1]);
      const e = y < b[1] ? a : b,
        f = y < b[1] ? b : c;
      const u = (y - e[1]) / (f[1] - e[1]);
      let x0 = a[0] + v * (c[0] - a[0]),
        x1 = e[0] + u * (f[0] - e[0]);
      let z0 = a[2] + v * (c[2] - a[2]),
        z1 = e[2] + u * (f[2] - e[2]);
      if (x1 < x0) {
        [x0, x1] = [x1, x0];
        [z0, z1] = [z1, z0];
      }
      const dz = (z1 - z0) / (x1 - x0),
        start = max(0, Math.ceil(x0));
      let z = z0 + (start - x0) * dz;
      if (lightPass) {
        for (let i = y * w + start, end = y * w + min(w, x1); i < end; i++, z += dz) if (z > shadow[i]) shadow[i] = z;
        continue;
      }
      for (let i = y * w + start, end = y * w + min(w, x1); i < end; i++, z += dz) {
        if (z < depth[i]) continue;
        depth[i] = z;
        pixels[i * 3] = r;
        pixels[i * 3 + 1] = g;
        pixels[i * 3 + 2] = bl;
      }
    }
  }
  function quad(a: Point, b: Point, c: Point, d: Point, color: number, f: number) {
    triangle(a, b, c, color, f);
    triangle(a, c, d, color, f);
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, rot = 0) {
    const a = cos(rot),
      b = sin(rot);
    const pt = (i: number, j: number, k: number) =>
      project(x + (i * w * a - j * h * b) / 2, y + (j * h * a + i * w * b) / 2, z + (k * d) / 2);
    const corners = [
      pt(-1, -1, 1),
      pt(1, -1, 1),
      pt(1, 1, 1),
      pt(-1, 1, 1),
      pt(-1, -1, -1),
      pt(1, -1, -1),
      pt(1, 1, -1),
      pt(-1, 1, -1),
    ];
    const face = (i: number, j: number, k: number, l: number, f: number) =>
      quad(corners[i], corners[j], corners[k], corners[l], color, f);
    face(0, 1, 2, 3, 0.81 - 0.31 * sin(yaw));
    face(4, 5, 6, 7, 0.53);
    face(3, 2, 6, 7, 1.14 + 0.21 * b);
    face(0, 1, 5, 4, 0.42);
    face(0, 3, 7, 4, 1.27 + 0.09 * sin(yaw));
    face(1, 2, 6, 5, 0.51 + 0.28 * b);
  }
  // Lathed object with a bevel, cap and specular strip. Axis may face the camera.
  function lathe(
    x: number,
    y: number,
    z: number,
    base: number,
    top: number,
    h: number,
    color: number,
    front = false,
    n = 64,
  ) {
    const point = (a: number, r: number, t: number) =>
      front ? project(x + sin(a) * r, y + cos(a) * r, z + t) : project(x + sin(a) * r, y + t, z + cos(a) * r);
    const cap = point(0, 0, h);
    let a = point(0, base, 0),
      b = point(0, top, h);
    for (let i = 1; i <= n; i++) {
      const ang = (i * tau) / n,
        c = point(ang, top, h),
        d = point(ang, base, 0);
      const theta = ang - PI / n + (front ? -0.7 : yaw + 0.65);
      const metal = color === brass || color === honey;
      const shine = metal || color === 0x113936 || color === mahogany;
      const f =
        0.38 +
        0.48 * max(0, cos(theta)) +
        (shine ? 1.17 : 0.45) * max(0, cos(theta + 0.12)) ** (shine ? 97 : 12) +
        (shine ? 0.92 : 0.34) * max(0, cos(theta - 1.84)) ** 33 +
        0.67 * max(0, cos(theta + 0.78)) ** 14 +
        (metal ? 0.17 * sin(9 * theta) : 0);
      quad(a, b, c, d, color, f);
      if (top > 0) triangle(b, c, cap, color, front ? 1 : 1.19);
      a = d;
      b = c;
    }
  }

  // Reconstruct world position from the z-buffer. Sample a soft penumbra, then
  // apply material grain, bounce and edge lighting. The ground shares the same shadow map.
  function shade() {
    const cp = cos(pitch),
      sp = sin(pitch),
      ca = cos(yaw),
      sa = sin(yaw);
    const limits = shot.emphasis ? 1 : 0;
    for (let j = 0; j < height; j++) {
      const v = (cy - j) / focal;
      const ground = (camY + 10 * sp) / (sp - v * cp);
      for (let i = 0, k = j * width; i < width; i++, k++) {
        const d = depth[k];
        const distance = d ? 1 / d : ground;
        if (!d && (distance > 15 || distance < 0)) continue;
        const b = 10 - distance,
          a = ((i - cx) * distance) / focal + camX;
        const z = b * cp - v * distance * sp,
          y = d ? camY + b * sp + v * distance * cp : 0;
        const wx = a * ca - z * sa,
          wz = z * ca + a * sa;
        const sx = round(256 + (wx + 0.72 * y) * 62),
          sy = round(256 + (wz - 0.36 * y) * 62);
        let shade = 0;
        if (sx >= 5 && sx < 507 && sy >= 5 && sy < 507) {
          const q = sy * size + sx,
            bias = 1 + y + (d ? 0.04 : 0.002);
          shade = +(shadow[q] > bias) * 0.2;
          for (let r = 1; r < 5; r++) {
            const dy = r * size;
            shade +=
              0.05 *
              (+(shadow[q + r] > bias) + +(shadow[q - r] > bias) + +(shadow[q + dy] > bias) + +(shadow[q - dy] > bias));
          }
        }
        const idx = k * 3;
        const grain = wood[((floor((d ? y : wz) * 118) & 255) << 8) + (floor(wx * 59) & 255)];
        const key = 1 / (1 + 0.12 * (wx + 1.62) ** 2);
        if (!d) {
          const fade = ease((15 - distance) / 4.9);
          const vignette = (1 - 0.52 * ((i - 640) / 640) ** 2) * (limits ? 0.07 + 0.93 * ease((i - 200) / 500) : 1);
          const join = outside ? 0 : (floor(wz * 115) & 63) < 2 ? 23 : 0;
          const glow = (outside ? 58 : 37) + key * (outside ? 54 : 123) + grain - join;
          const val = glow * vignette * (1 - 0.74 * shade);
          pixels[idx] = pixels[idx] * (1 - fade) + fade * (val * (outside ? 0.9 : 1) + 6);
          pixels[idx + 1] = pixels[idx + 1] * (1 - fade) + fade * (val * (outside ? 0.92 : 0.57) + 8);
          pixels[idx + 2] = pixels[idx + 2] * (1 - fade) + fade * (val * (outside ? 0.6 : 0.31) + 13);
          continue;
        }
        const rough = pixels[idx] > pixels[idx + 1] && pixels[idx + 1] < 150;
        const detail = grain * (rough ? 0.93 : 0.19);
        let ambient = 1;
        if (i > 10 && i < width - 10 && j > 10 && j < height - 10) {
          for (let r = 2; r <= 10; r += 4) {
            const yoff = r * width;
            ambient -=
              0.035 *
              (+(depth[k + r] > d + 0.0007) +
                +(depth[k - r] > d + 0.0007) +
                +(depth[k + yoff] > d + 0.0007) +
                +(depth[k - yoff] > d + 0.0007));
          }
        }
        const light = ambient * (1 - 0.54 * shade) * (0.66 + 0.39 * key + 0.09 * y);
        const rim = i > 2 && depth[k - 2] < d - 0.003 ? key * 72 : 0;
        const fill = detail + rim + key * max(0, y - 1) * 9;
        pixels[idx] = min(255, max(0, pixels[idx] * light + fill + 5));
        pixels[idx + 1] = min(255, max(0, pixels[idx + 1] * light + 0.81 * fill + 6));
        pixels[idx + 2] = min(255, max(0, pixels[idx + 2] * light + 0.61 * fill + 12));
      }
    }
  }

  function build(t: number, motif: Shot['motif']) {
    const u = ease(t);
    const rise = (i: number) => ease((t - 0.045 * i) * 3.3);
    const tile = (y: number, w: number, d: number, c: number) => box(0, y, 0, w, 0.085, d, c);
    const tree = (x: number, z: number, h: number) => {
      box(x, 0.21, z, 0.055, 0.42, 0.055, oak);
      for (let j = 0; j < 7; j++)
        lathe(x, 0.23 + h * 0.112 * j, z, h * (0.245 - j * 0.022), 0, h * 0.39, j % 2 ? 0x245345 : 0x316650, false, 12);
    };
    switch (motif) {
      case 'warehouse': {
        for (let i = 0; i < 4; i++)
          for (let k = 0; k < 3; k++) {
            const x = (i - 1.5) * 1.02,
              y = 0.39 + k * 0.79,
              z = i === 2 && k === 2 ? 0.16 * u : 0.045 * sin(i * 3 + k);
            if (k === 2 && i === 0) continue;
            box(x, y, z, 0.98, 0.74, 1, mahogany);
            for (let j = 0; j < 5; j++)
              box(
                x,
                y + (j - 2) * 0.14,
                z,
                0.985,
                0.134,
                1.01,
                [0xb1784b, 0x9d613e, 0xb47549, 0xca8854][(j + k + i) % 4],
              );
            for (const dx of [-0.41, 0.41])
              for (const dy of [-0.24, 0.24]) lathe(x + dx, y + dy, z + 0.529, 0.019, 0.019, 0.013, dark, true, 10);
            for (const dx of [-0.41, 0.41]) box(x + dx, y, z + 0.505, 0.085, 0.74, 0.04, oak);
            for (const dy of [-0.31, 0.31]) box(x, y + dy, z + 0.515, 0.98, 0.06, 0.045, 0xe4a767);
            box(x, y, z + 0.52, 0.76, 0.08, 0.04, 0xd19960, 0.61);
            box(x - 0.21, y + 0.1, z + 0.53, 0.2, 0.15, 0.028, ivory);
            for (let j = 0; j < 3; j++) box(x - 0.21, y + 0.07 + j * 0.032, z + 0.55, 0.13, 0.012, 0.01, dark);
          }
        break;
      }
      case 'wine':
      case 'table': {
        if (motif === 'table') lathe(0, 0.03, 0, 1.89, 1.73, 0.17, mahogany);
        for (let i = -1; i <= 1; i++) {
          if (i && prop?.solo) continue;
          const x = i * 1.03,
            z = i ? -0.35 : 0.4,
            base = motif === 'table' ? 0.2 : 0;
          if (i && motif === 'table') {
            lathe(x, base, z, 0.32, 0.27, 0.045, brass);
            lathe(x, base, z, 0.025, 0.025, 1.02, ivory);
            for (let j = 0; j < 10; j++) {
              const radius = (k: number) => 0.073 + 0.343 * sqrt(1 - (1 - k / 10) ** 2);
              lathe(x, 1.22 + j * 0.043, z, radius(j), radius(j + 1), 0.043, 0x691631);
            }
            lathe(x, 1.65, z, 0.416, 0.375, 0.35, 0x9d2036);
            lathe(x, 2, z, 0.385, 0.395, 0.025, honey);
            continue;
          }
          const s = i ? 0.85 : 1,
            c = i === 1 ? mahogany : 0x113936;
          const piece = (bottom: number, r: number, q: number, h: number, col: number) =>
            lathe(x, base + bottom * s, z, r * s, q * s, h * s, col, false, 128);
          piece(0, 0.41, 0.43, 0.1, c);
          piece(0.1, 0.43, 0.43, 1.52, c);
          for (let j = 0; j < 14; j++)
            piece(1.62 + j * 0.031, 0.43 - 0.285 * ease(j / 14), 0.43 - 0.285 * ease((j + 1) / 14), 0.031, c);
          piece(2.054, 0.145, 0.137, 0.746, c);
          piece(0.39, 0.437, 0.437, 0.92, ivory);
          piece(0.39, 0.44, 0.44, 0.038, brass);
          piece(1.27, 0.44, 0.44, 0.028, brass);
          piece(2.33, 0.15, 0.145, 0.45, i ? wine : brass);
          piece(2.7, 0.16, 0.16, 0.1, honey);
          lathe(x, 0.91 * s + base, z + 0.417 * s, 0.145 * s, 0.145 * s, 0.046, wine, true, 16);
          box(x, 0.6 * s + base, z + 0.437 * s, 0.35 * s, 0.023, 0.014, mahogany);
          piece(2.34, 0.154, 0.153, 0.032, honey);
          for (let j = 0; j < 6; j++) piece(2.665 + j * 0.018, 0.162, 0.162, 0.009, brass);
          for (const side of [-1, 1])
            for (let j = 0; j < 4; j++) {
              const offset = 0.02 * j;
              box(
                x + side * 0.17 * s,
                base + (0.62 + offset) * s,
                z + 0.41 * s,
                0.035,
                0.008,
                0.014,
                brass,
                side * 0.28,
              );
            }
          for (const r of [0.118, 0.091, 0.058])
            lathe(
              x,
              0.91 * s + base,
              z + (0.467 - r * 0.04) * s,
              r * s,
              r * s,
              0.006,
              r === 0.091 ? wine : brass,
              true,
              36,
            );
        }
        break;
      }
      case 'auction': {
        lathe(0, 0, 0, 1.24, 1.15, 0.14, mahogany);
        lathe(0, 0.14, 0, 1.16, 1.12, 0.065, brass);
        lathe(0, 0.205, 0, 1.1, 0.97, 0.18, oak);
        // The title shot swings from a fixed grip and settles on the block.
        const a = prop
          ? 0.036 - 0.7 * (1 - ease((t - 0.32) * 6)) - 0.1 * exp(-((t - 0.52) ** 2) / 0.0004)
          : 0.036 + 0.62 * (1 - ease((t - 0.31) * 5.2)) + 0.12 * exp(-((t - 0.55) ** 2) / 0.002);
        const x = prop ? 1.42 - 1.82 * cos(a) : -0.65,
          y = prop ? 1.17 - 1.82 * sin(a) : 1.103 + 1.45 * (a - 0.036);
        // Turned walnut mallet, pivoting about the grip.
        function turned(offset: number, sections: number[][], handle = false) {
          const point = (length: number, r: number, theta: number) => {
            const i = handle ? length : r * cos(theta),
              j = handle ? r * cos(theta) : length;
            return project(x + i * cos(a) - j * sin(a), y + i * sin(a) + j * cos(a), r * sin(theta));
          };
          for (const [to, r, q, color] of sections) {
            for (let k = 0; k < 64; k++) {
              const lo = (k * tau) / 64,
                hi = ((k + 1) * tau) / 64;
              const f =
                0.48 +
                0.48 * max(0, cos(lo - 0.54)) +
                0.88 * max(0, cos(lo - 0.92)) ** 30 +
                0.64 * max(0, cos(lo - 2.72)) ** 18;
              quad(point(offset, r, lo), point(offset, r, hi), point(to, q, hi), point(to, q, lo), color, f);
            }
            offset = to;
          }
        }
        turned(
          0.22,
          [
            [0.64, 0.17, 0.106, mahogany],
            [1.5, 0.106, 0.08, mahogany],
            [1.6, 0.13, 0.14, brass],
            [1.79, 0.15, 0.196, oak],
            [2.35, 0.196, 0.13, mahogany],
            [2.42, 0.13, 0.08, oak],
            [2.43, 0.08, 0, brass],
          ],
          true,
        );
        for (const side of [-1, 1]) {
          turned(0, [
            [0.205 * side, 0.452, 0.452, brass],
            [0.24 * side, 0.464, 0.464, honey],
            [0.43 * side, 0.445, 0.375, mahogany],
            [0.46 * side, 0.435, 0.435, brass],
            [0.54 * side, 0.415, 0.532, mahogany],
            [0.66 * side, 0.532, 0.532, oak],
            [0.7 * side, 0.532, 0.481, mahogany],
            [0.701 * side, 0.481, 0, oak],
          ]);
        }
        break;
      }
      case 'bank':
      case 'estate': {
        const home = motif === 'estate';
        if (home)
          for (const side of [-1, 1]) {
            const x = side * 1.94;
            box(x, 0.75, -0.28, 0.89, 1.5, 1.65, mahogany);
            box(x, 1.55, -0.28, 0.96, 0.14, 1.69, slate);
            for (let j = 0; j < 4; j++) box(x, 1.64 + j * 0.093, -0.28, 0.92 - j * 0.19, 0.1, 1.69 - j * 0.26, slate);
            for (const y of [0.49, 1.13]) box(x, y, 0.56, 0.24, 0.38, 0.036, honey);
          }
        for (let i = 0; i < 3; i++) tile(0.06 + 0.1 * i, 4 - 0.17 * i, 2.24 - 0.15 * i, i === 1 ? brass : ivory);
        box(0, 1.12, -0.21, 3.39, 1.68, 1.2, home ? oak : slate);
        for (let i = -2; i <= 2; i++) {
          box(i * 0.63, 1.05, 0.4, 0.42, 1.46, 0.05, mahogany);
          box(i * 0.63, 1.25, 0.443, 0.32, 0.76, 0.05, rise(i + 2) > 0.65 ? honey : teal);
          box(i * 0.63, 1.25, 0.477, 0.035, 0.76, 0.025, oak);
          box(i * 0.63, 1.25, 0.477, 0.34, 0.035, 0.025, oak);
        }
        for (let i = -1; i <= 1; i++)
          for (const s of [-1, 1]) {
            const x = (i * 2 + s * 0.5) * 0.63;
            lathe(x, 0.28, 0.74, 0.128, 0.099, 1.58, ivory, false, 16);
            for (const y of [0.33, 1.83]) box(x, y, 0.74, 0.32, 0.14, 0.31, ivory);
          }
        tile(1.95, 3.72, 2.05, brass);
        tile(2.04, 3.91, 2.11, ivory);
        for (let i = 0; i < 15; i++) box(0, 2.11 + i * 0.046, 0, 3.77 - 0.248 * i, 0.05, 2, home ? mahogany : ivory);
        for (const s of [-1, 1]) {
          box(0.96 * s, 2.46, 0, 2.1, 0.105, 2.15, home ? slate : brass, -s * 0.34);
          tree(2.12 * s, 0.94, 1.1);
        }
        if (!home) {
          lathe(0, 2.35, 1.01, 0.19, 0.19, 0.05, brass, true);
          lathe(0, 2.35, 1.06, 0.13, 0.13, 0.04, ivory, true);
        }
        break;
      }
      case 'vineyard': {
        for (let i = 0; i < 4; i++) box(0, 0.06, -1.5 + i * 0.8, 4.1, 0.12, 0.83, 0x71804b);
        for (let i = -3; i <= 3; i++) {
          const x = i * 0.59;
          for (let j = 0; j < 6; j++) {
            const z = -0.81 + j * 0.36;
            box(x, 0.36, z, 0.05, 0.59, 0.05, oak);
            for (let layer = 0; layer < 3; layer++) {
              const hue = [0x4c682c, 0x92a13c, 0x78852c][layer];
              const y = 0.38 + 0.115 * layer + 0.033 * sin(j * 7 + i * 3 + layer);
              lathe(x + 0.046 * sin(i + j + layer + t * 3), y, z, 0.195, 0.124, 0.17, hue, false, 10);
            }
          }
          for (const z of [-0.95, 1.16]) box(x, 0.45, z, 0.048, 0.74, 0.05, mahogany);
          box(x, 0.64, 0.1, 0.016, 0.014, 2.1, ivory);
        }
        box(0, 0.85, -1.45, 1.4, 1.32, 0.94, ivory);
        for (const s of [-1, 1]) box(s * 0.39, 1.68, -1.45, 0.96, 0.12, 1.05, mahogany, -s * 0.49);
        box(0, 0.83, -0.96, 0.43, 0.89, 0.06, mahogany);
        for (const s of [-1, 1]) tree(1.53 * s, -1.75, 2.22);
        break;
      }
      case 'money': {
        for (let i = 0; i < 4; i++) {
          const n = [5, 10, 16, 8][i],
            x = i * 1.04 - 1.56;
          for (let j = 0; j < n; j++) {
            const y = 0.143 * j + 0.73 * (1 - ease(4 * t - j * 0.12 - i * 0.15));
            lathe(x, y, 0, 0.47, 0.48, 0.109, brass, false, 24);
            lathe(x, y + 0.109, 0, 0.48, 0.456, 0.033, honey, false, 24);
          }
        }
        break;
      }
      case 'city': {
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 6; i++) {
            const x = i * 0.72 - 1.8 + j * 0.13,
              h = (j ? 1 : 2.3) + 0.46 * sin(shot.seed + i * 5 + j) + 0.36 * rise(i);
            box(x, h / 2, j - 0.62, 0.65, h, 0.68, i % 2 ? slate : teal);
            box(x, h, j - 0.62, 0.68, 0.06, 0.71, brass);
            for (let k = 0; k < h - 0.24; k += 0.25)
              for (let w = -1; w <= 1; w++)
                box(x + w * 0.18, k + 0.18, j - 0.27, 0.09, 0.12, 0.025, (i + w + round(k * 4)) % 4 ? dark : honey);
          }
        break;
      }
      case 'books':
      case 'ledger': {
        for (let i = 0; i < 6; i++) {
          const x = 0.17 * sin(i * 3) + (i === 5 ? 0.45 * u : 0),
            y = 0.185 + 0.37 * i,
            z = i === 5 ? 0.48 * u : 0;
          const color = [teal, mahogany, slate, wine][i % 4];
          box(x, y, z, 2.84, 0.28, 1.68, ivory);
          for (const s of [-1, 1]) box(x, y + s * 0.157, z, 2.94, 0.045, 1.78, color);
          box(x, y, z + 0.887, 2.88, 0.344, 0.072, color);
          for (const dx of [-1.22, -1.12, 1.12, 1.22]) box(x + dx, y, z + 0.93, 0.043, 0.33, 0.02, brass);
          box(x, y, z + 0.93, i % 2 ? 0.83 : 1.19, 0.076, 0.02, honey);
        }
        if (motif === 'ledger') {
          box(0, 2.25, 0, 0.31, 0.044, 1.81, wine);
          box(0, 1.75, 0.97, 0.31, 1, 0.05, wine);
          lathe(0, 1.35, 1, 0.27, 0.27, 0.07, brass, true);
          lathe(0, 1.35, 1.08, 0.21, 0.21, 0.04, wine, true);
        }
        break;
      }
      case 'road': {
        box(0, 0.05, 0, 4.6, 0.12, 1.92, slate);
        for (let i = -3; i <= 3; i++) box(i * 0.69, 0.13, 0.71, 0.42, 0.025, 0.06, ivory);
        for (let i = 0; i < 6; i++) tree(i * 0.8 - 2, -1.21, 1.39 + 0.73 * sin(i * 4));
        const x = -0.84 + 1.68 * u;
        box(x, 0.65, 0, 2.45, 0.57, 0.92, wine);
        box(x - 0.15, 1.16, 0, 1.32, 0.52, 0.86, mahogany);
        box(x - 0.15, 1.43, 0, 1.48, 0.09, 0.94, brass);
        for (const k of [-1, 1]) {
          box(x - 0.15 + 0.32 * k, 1.19, 0.444, 0.56, 0.36, 0.033, teal);
          box(x + 1.24 * k, 0.6, 0, 0.1, 0.19, 0.99, ivory);
          for (const j of [-1, 1]) {
            lathe(x + k * 0.78, 0.425, 0.46 * j - 0.11, 0.32, 0.32, 0.22, dark, true);
            lathe(x + k * 0.78, 0.425, 0.577, 0.17, 0.17, 0.03, ivory, true);
            box(x + k * 0.78, 0.425, 0.615, 0.24, 0.045, 0.019, brass, -5.25 * u);
          }
        }
        break;
      }
      case 'network': {
        for (let i = 0; i < 9; i++) {
          const angle = (tau * i) / 9 + 0.31 * u,
            r = 1.31 + 0.13 * sin(i + t * 4),
            z = 0.62 * cos(2 * angle);
          const x = cos(angle) * r,
            y = sin(angle) * r;
          box(x / 2, y / 2 + 1.41, 0, r, 0.035, 0.035, brass, angle);
          lathe(x, 1.41 + y, min(0, z), 0.027, 0.027, Math.abs(z), brass, true, 8);
          lathe(x, 1.41 + y, z, 0.17, 0.17, 0.14, i % 3 ? teal : brass, true, 16);
        }
        lathe(0, 1.41, 0, 0.46, 0.46, 0.32, ivory, true);
        lathe(0, 1.41, 0.33, 0.32, 0.32, 0.1, wine, true);
        break;
      }
      case 'clock': {
        lathe(0, 1.43, -0.29, 1.42, 1.42, 0.51, brass, true, 72);
        lathe(0, 1.43, 0.225, 1.31, 1.31, 0.05, dark, true, 72);
        for (let i = 0; i < 60; i++) {
          const a = (i * tau) / 60;
          box(
            1.16 * cos(a),
            1.43 + 1.16 * sin(a),
            0.29,
            i % 5 ? 0.069 : 0.225,
            i % 5 ? 0.024 : 0.054,
            0.026,
            i % 5 ? brass : ivory,
            a,
          );
        }
        for (const [a, l, c, z] of [
          [2.63, 0.68, ivory, 0.33],
          [1.34 - 0.37 * u, 1.04, honey, 0.37],
          [1.57 - 0.105 * 8 * t, 1.14, wine, 0.42],
        ]) {
          box(l * 0.5 * cos(a), 1.43 + l * 0.5 * sin(a), z, l, 0.056, 0.03, c, a);
        }
        lathe(0, 1.43, 0.43, 0.105, 0.105, 0.09, brass, true);
        break;
      }
      case 'camera': {
        box(0, 1.04, 0, 2.59, 1.62, 1.26, slate);
        for (const s of [-1, 1]) {
          box(1.16 * s, 1.03, 0, 0.11, 1.64, 1.29, brass);
          lathe(0.65 * s, 2.24, -0.19, 0.605, 0.605, 0.4, brass, true);
          for (let j = 0; j < 6; j++) {
            const a = (j * PI) / 3 + u * 4;
            lathe(0.65 * s + 0.38 * cos(a), 2.24 + 0.38 * sin(a), 0.22, 0.145, 0.145, 0.025, dark, true, 16);
          }
        }
        lathe(0, 1, 0.62, 0.51, 0.71, 0.6, dark, true);
        lathe(0, 1, 1.23, 0.71, 0.71, 0.1, brass, true);
        lathe(0, 1, 1.34, 0.61, 0.61, 0.04, teal, true);
        lathe(0, 1, 1.39, 0.43, 0.43, 0.02, dark, true);
        lathe(-0.15, 1.17, 1.43, 0.087, 0.087, 0.02, ivory, true);
        break;
      }
      case 'key': {
        const a = -0.8 + 0.51 * u;
        const part = (x: number, y: number, w: number, h: number, c: number) =>
          box(x * cos(a) - y * sin(a), 1.44 + x * sin(a) + y * cos(a), 0, w, h, 0.22, c, a);
        part(0.36, 0, 2.73, 0.23, brass);
        part(1.52, -0.31, 0.28, 0.5, honey);
        part(1.06, -0.21, 0.25, 0.36, brass);
        for (let i = 0; i < 32; i++) {
          const q = (i * tau) / 32,
            x = -1.13 + 0.6 * cos(q),
            y = 0.6 * sin(q);
          box(
            x * cos(a) - y * sin(a),
            1.44 + x * sin(a) + y * cos(a),
            0,
            0.21,
            0.15,
            0.24,
            i % 3 ? honey : brass,
            a + q,
          );
        }
        break;
      }
    }
  }

  function draw(t: number) {
    if (!layout) return build(t, shot.motif);
    for (prop of layout.props) build(t, prop.motif);
  }

  return (frame: number) => {
    const t = (frame - shot.start) / max(1, shot.end - shot.start - 1),
      u = ease(t);
    bg.copy(pixels);
    depth.fill(0);
    yaw = direction * (0.26 + 0.31 * (u - 0.5));
    pitch = shot.lens === 2 ? 0.54 - 0.24 * u : 0.12 + 0.08 * u;
    if (shot.lens === 3) yaw = direction * (0.46 - 0.72 * u);
    focal = shot.emphasis
      ? shot.lens === 1
        ? 1640 - 194 * u
        : 1240 + 190 * u
      : shot.lens === 1
        ? 1910 - 260 * u
        : 1470 + 250 * u;
    if (shot.motif === 'auction') focal *= 0.96;
    if (shot.motif === 'vineyard') {
      pitch = 0.32 + 0.1 * u;
    }
    cx = shot.emphasis ? 902 : 640;
    cy = 349;
    camX = shot.lens === 3 ? 0.56 * (u - 0.5) : 0;
    camY = shot.motif === 'vineyard' ? 1.08 : 1.4;
    if (layout) {
      ({ yaw, pitch, focal, cx, cy, camY } = layout.camera(u));
      camX = 0;
    }
    shadow.fill(0);
    lightPass = true;
    draw(t);
    lightPass = false;
    draw(t);
    shade();
    if (text) {
      const alpha = ease(t * 6) * (1 - ease((t - 0.87) * 8)),
        y0 = round(324 - text.info.height / 2 + 18 * (1 - alpha));
      for (let y = -30; y < text.info.height; y++) {
        if (y < 0 && y !== -30 && y !== -29) continue;
        for (let x = 0; x < (y < 0 ? 82 : text.info.width); x++) {
          const k = ((y + y0) * width + x + 86) * 3,
            j = (y * text.info.width + x) * 4;
          const a = alpha * (y < 0 ? 1 : text.data[j + 3] / 255);
          if (!a) continue;
          for (let c = 0; c < 3; c++)
            pixels[k + c] = round(pixels[k + c] * (1 - a) + a * (y < 0 ? [231, 172, 86][c] : text.data[j + c]));
        }
      }
    }
    return pixels;
  };
}
