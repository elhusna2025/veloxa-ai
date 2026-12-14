import { forestStage } from './documentary-forest-stage';
import { insertCamera } from './documentary-inserts';
import sharp from 'sharp';
import { join } from 'node:path';
import type { DirectedShot, SetName } from '../documentary-direction';
import { documentaryStage, width, height } from './documentary-stage';
import { camera, studioHead, type Camera } from './documentary-camera';
import { book, bottle, crate, cup, papers, performer } from './documentary-company';

const { sin, cos, PI, abs, min, max } = Math;
const cream = 0xffeac2,
  brass = 0xe4ac56,
  ink = 0x193245,
  wood = 0x925237,
  oak = 0xc18652,
  leaf = 0x577e4a,
  red = 0x953c34;
const schemes: Record<SetName, number> = {
  auction: 0x722938,
  warehouse: 0x565d66,
  cellar: 0x58303a,
  shop: 0x14675e,
  cafe: 0x9a4d40,
  kitchen: 0x6d9993,
  desk: 0x38636c,
  news: 0x627986,
  library: 0x294443,
  bank: 0x355066,
  hall: 0x845444,
  school: 0x438078,
  workshop: 0x6b7469,
  farm: leaf,
  land: leaf,
  town: ink,
  home: 0x557277,
  road: ink,
  stage: ink,
  office: 0x596687,
  lobby: 0x906133,
  archive: 0x486050,
  court: 0x604133,
  orchard: leaf,
  site: 0x53716e,
};
const has = (s: SetName, ...options: SetName[]) => options.includes(s);
function tree(g: Camera, x: number, z: number, h: number, c: number) {
  g.rod([x, 0, z], [x, h * 0.8, z], h * 0.043, wood, h * 0.024, 7);
  for (let i = 0; i < 3; i++)
    g.ball(
      x + sin(i * 4) * h * 0.115,
      h * (0.6 + i * 0.13),
      z,
      h * (0.23 - 0.026 * i),
      h * 0.236,
      h * 0.218,
      i === 2 ? c + 0x0c0a00 : c,
      8,
    );
}
function car(g: Camera, x: number, z: number, c: number, t: number) {
  g.box(x, 0.401, z, 2.2, 0.379, 0.92, c);
  g.box(x - 0.13, 0.74, z, 1.24, 0.39, 0.81, c);
  for (const d of [-1, 1]) {
    g.box(x - 0.13 + d * 0.291, 0.756, z + 0.418, 0.517, 0.279, 0.018, 0x294852);
    g.box(x + d * 1.056, 0.427, z + 0.461, 0.089, 0.112, 0.018, d > 0 ? cream : red);
    const u = x + d * 0.709;
    g.rod([u, 0.237, z + 0.39], [u, 0.237, z + 0.51], 0.226, 0x1a2031, 0.226, 20);
    g.rod([u, 0.237, z + 0.51], [u, 0.237, z + 0.518], 0.125, cream, 0.125, 16);
    g.ball(u + 0.072 * sin(t * 23), 0.237 + 0.072 * cos(t * 23), z + 0.529, 0.02, 0.02, 0.012, ink, 8);
  }
}
function vista(g: Camera, s: DirectedShot, t: number) {
  const { box, rod, ball } = g;
  const { set, action, variant: v } = s;
  for (let i = -3; i < 17; i++) box(0, -0.123, -i, 48, 0.238, 1.008, set === 'town' ? 0x86796e : 0x859653);
  for (let j = 0; j < 11; j++) {
    const a = j * 3.55 - 18;
    ball(a, -0.5, -16 - (j % 3), 5.81, 2 + 1.85 * sin(j + v) ** 2, 3.23, j % 2 ? 0x526e74 : 0x566874, 12);
  }
  if (set === 'town') {
    for (let j = -7; j <= 7; j++) {
      const y = 1.5 + 5.5 * sin(j * 16 + s.seed) ** 2;
      const x = j * 1.75;
      box(x, y * 0.5, -5, 1.68, y, 1.45, [0x316370, 0x425068, 0x805b46][(j + 9) % 3]);
      for (let k = 0; k < y - 0.35; k += 0.5)
        for (let n = -1; n <= 1; n++)
          box(x + n * 0.435, k + 0.278, -4.257, 0.29, 0.227, 0.04, (n + j + Math.round(k * 2)) % 4 ? 0x83b2b5 : cream);
    }
  }
  if (action === 'arrive') {
    const bank = set === 'bank',
      build = set === 'site',
      wall = bank ? 0xd9c398 : build ? 0xc99662 : [0xf6d5ae, 0xac6448, 0x93aaa2][v];
    box(0, 1.2, -2.2, 5.58, 2.4, 2.52, wall);
    for (let i = 0; i < 11; i++)
      box(0, 2.422 + i * 0.062, -2.2, 6.12 - i * 0.085, 0.067, 2.99 - i * 0.247, bank ? ink : [red, ink, 0x526463][v]);
    box(0, 1.02, -0.92, 0.85, 2.042, 0.118, wood);
    box(0, 0.874, -0.832, 0.08, 1.742, 0.039, oak);
    for (let j = 0; j < 4; j++)
      box(0, 0.06 + j * 0.102, -0.34 - j * 0.157, 2.63 - j * 0.12, 0.118, 1.101 - j * 0.148, 0xe4c9a5);
    for (const d of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const x = d * (1.31 + 0.949 * i);
        box(x, 1.388, -0.918, 0.664, 1.18, 0.072, cream);
        box(x, 1.388, -0.859, 0.538, 1.068, 0.052, ink);
        box(x, 1.388, -0.813, 0.044, 1.068, 0.051, cream);
        box(x, 1.388, -0.813, 0.534, 0.046, 0.05, cream);
      }
      if (!bank && v === 1) box(d * 1.976, 2.81, -1.63, 0.458, 1.035, 0.634, wood);
      if (!bank && v === 2) box(d * 2.576, 0.812, -0.12, 1.488, 1.63, 1.67, wall);
      for (let i = 0; i < (bank ? 3 : 1); i++) {
        const x = d * (0.84 + 0.79 * i);
        rod([x, 0.26, -0.39], [x, 2.224, -0.39], 0.119, cream, 0.098, 14);
        box(x, 2.202, -0.39, 0.303, 0.16, 0.31, cream);
      }
      tree(g, d * 3.364, -0.54, 3.31, leaf);
    }
    box(0, 2.394, -0.49, bank ? 5.8 : 2.54, 0.297, 1.31, cream);
    box(0, 0.002, 1.4, 2.6, 0.021, 3.29, 0xc6ac85);
    if (build)
      for (let j = 0; j < 3; j++) {
        box(-1.83 + j * 0.48, 1.26, 0.034, 0.057, 2.52, 0.06, oak);
        box(-1.33, 0.52 + j * 0.655, 0.034, 1.24, 0.066, 0.06, oak);
      }
  }
  if (action === 'travel' || set === 'town') {
    box(0, 0.002, 0, 32, 0.023, 2.24, 0x484c54);
    for (let i = -7; i <= 7; i++) box(i * 1.34, 0.018, 0.94, 0.64, 0.018, 0.075, cream);
    car(g, -2.96 + t * 5.9, 0, [red, 0x146a73, 0xe39d3c][v], t);
    if (set === 'town') car(g, 3 + t * 2, -1.53, brass, t);
  }
  for (let j = -6; j <= 6; j++) {
    const x = j * 1.87;
    if (action !== 'arrive' || abs(j) > 1)
      tree(
        g,
        x,
        -2.12 - 0.93 * cos(j * 7 + s.seed),
        1.19 + 0.9 * sin(j * 3.86 + v) ** 2,
        (j + v) % 3 ? leaf : 0xa6993c,
      );
  }
  if (set === 'farm' || set === 'orchard') {
    for (let i = -5; i <= 5; i++) {
      if (i === 0) continue;
      for (let j = 0; j < 7; j++) {
        const z = (s.cast ? 0.49 : 1.77) - j * 0.72,
          x = i * 0.936;
        rod([x, 0, z], [x, 0.838, z], 0.036, wood, 0.036, 6);
        ball(x, 0.681, z, 0.33, 0.278, 0.558, (i + j) % 2 ? 0x365e38 : leaf, 8);
        for (const d of [-1, 1])
          ball(x + d * 0.151, 0.578, z + 0.43, 0.063, 0.085, 0.058, s.wineStory ? 0x622646 : red, 8);
      }
    }
  }
}
function room(g: Camera, s: DirectedShot, t: number) {
  const { box, ball, rod } = g,
    { set, variant: v } = s;
  const color = schemes[set],
    day = has(set, 'news', 'school', 'office', 'kitchen', 'home', 'workshop', 'lobby');
  if ((s.action === 'bid' || (set === 'desk' && s.action === 'write')) && v > 0) {
    // Short floorboards avoid clipping a single oversized triangle behind the camera.
    for (let j = -5; j <= 5; j++)
      for (let k = -4; k <= 1; k++) box(j, -0.055, k, 1.002, 0.11, 1.002, (j + k) % 2 ? 0x764636 : wood);
  } else box(0, -0.059, -2, 23, 0.11, 14, wood);
  box(0, 2, -2.74, 21, 9, 0.26, color);
  for (const d of [-1, 1]) {
    box(0, 1 + d * 0.66, -2.535, 20, 0.063, 0.136, oak);
    const x = d * 2.14;
    if (
      (day && (d === (v === 1 ? 1 : -1) || set === 'office' || set === 'news')) ||
      (v === 1 && d === 1 && set !== 'warehouse')
    ) {
      box(x, 1.74, -2.536, 2.42, 2.61, 0.16, cream);
      box(x, 1.74, -2.41, 2.28, 2.45, 0.1, 0x9fd0dc);
      for (let j = -2; j <= 2; j++) {
        const h = 0.51 + 0.659 * sin(j * 11 + v) ** 2;
        box(x + j * 0.423, 0.5 + h * 0.5, -2.34, 0.413, h, 0.083, 0x688d9b);
      }
      for (let i = -1; i <= 1; i++) {
        box(x + i * 0.584, 1.74, -2.262, 0.052, 2.47, 0.078, cream);
        box(x, 1.74 + i * 0.609, -2.26, 2.282, 0.048, 0.072, cream);
      }
    } else if (has(set, 'auction', 'court', 'hall', 'cafe', 'lobby')) {
      for (let j = -5; j <= 5; j++)
        rod([x + j * 0.232, 0.02, -2.356], [x + j * 0.232, 3.96, -2.356], 0.153, 0x772738, 0.15, 10);
      box(x, 1.56, -2.145, 2.61, 0.114, 0.134, brass);
      box(x, 2.13, -2.084, 1.18, 0.947, 0.12, brass);
      box(x, 2.13, -2.009, 1.078, 0.859, 0.069, ink);
      ball(x + 0.192, 2.198, -1.951, 0.193, 0.193, 0.042, brass);
      for (let j = 0; j < 3; j++)
        ball(x - 0.298 + j * 0.282, 1.86, -1.94, 0.24, 0.103 + 0.096 * (j % 2), 0.031, 0x668585);
    } else {
      box(x, 1.191, -2.236, 2.531, 2.483, 0.589, 0x412f2c);
      for (let j = 0; j < 4; j++) {
        const y = 0.186 + j * 0.635;
        box(x, y, -2.015, 2.591, 0.073, 0.559, oak);
        if (set === 'warehouse') for (let k = -1; k <= 1; k++) crate(g, x + k * 0.785, y + 0.262, -1.819, 1.04);
        else if (has(set, 'cellar', 'shop') && s.wineStory)
          for (let k = -3; k <= 3; k++) bottle(g, x + k * 0.339, y + 0.044, -1.78, 0.93, (k + j) % 3 === 0);
        else
          for (let k = -7; k <= 7; k++) {
            const h = 0.296 + 0.21 * sin(s.seed + j * 8 + k) ** 2;
            box(
              x + 0.156 * k,
              y + 0.039 + h / 2,
              -1.828,
              0.147,
              h,
              0.251,
              [0x476676, red, 0x375651, oak, 0xd1b077][(k + j + 10) % 5],
            );
            box(x + 0.156 * k, y + 0.139, -1.696, 0.121, 0.028, 0.014, brass);
          }
      }
    }
    const px = d * (1.14 + 0.21 * v);
    rod([px, 2.46, -0.88], [px, 4.25, -0.88], 0.014, ink);
    ball(px, 2.324, -0.88, 0.099, 0.115, 0.099, 0xffe4a4);
    rod([px, 2.318, -0.88], [px, 2.52, -0.88], 0.248, has(set, 'kitchen', 'shop') ? 0x24665e : brass, 0.071, 20);
  }
  if (set === 'school') {
    box(0, 1.72, -2.057, 3.161, 1.704, 0.114, wood);
    box(0, 1.72, -1.965, 3.052, 1.607, 0.104, 0x18524c);
    for (let j = 0; j < 4; j++) box(-0.536, 1.36 + 0.225 * j, -1.902, 1.148 - 0.156 * j, 0.023, 0.041, cream);
  }
  if (set === 'auction' || set === 'court') {
    box(0, 0.69, -1.779, 1.56, 1.38, 0.51, wood);
    box(0, 1.403, -1.774, 1.663, 0.093, 0.577, oak);
    for (let j = -2; j <= 2; j++) box(0.288 * j, 0.798, -1.513, 0.072, 0.939, 0.051, oak);
  }
  if (set === 'cellar' || set === 'warehouse')
    for (let j = 0; j < 3; j++) {
      const y = 0.33 + j * 0.65;
      rod([0, y, -2.4], [0, y, -1.662], 0.32, wood, 0.32, 22);
      rod([0, y, -1.661], [0, y, -1.604], 0.313, brass, 0.304, 22);
      rod([0, y, -1.601], [0, y, -1.59], 0.273, oak, 0.273, 22);
    }
  if (set === 'kitchen' || set === 'cafe') {
    box(0, 0.523, -1.888, 2.16, 1.047, 0.736, 0x597579);
    box(0, 1.08, -1.838, 2.217, 0.095, 0.865, cream);
    for (let j = -2; j <= 2; j++) ball(0.115 * j, 1.211, -1.69, 0.081, 0.09, 0.083, j % 2 ? red : brass);
  }
  if (set === 'library' || set === 'desk' || set === 'home' || set === 'bank') {
    const a = t * 0.563;
    rod([0, 2.041, -2.49], [0, 2.041, -2.353], 0.368, brass, 0.357, 36);
    rod([0, 2.041, -2.35], [0, 2.041, -2.338], 0.313, cream, 0.313, 36);
    rod([0, 2.041, -2.31], [0.21 * cos(a), 2.041 + 0.21 * sin(a), -2.31], 0.018, ink);
    rod([0, 2.041, -2.31], [-0.12, 2.21, -2.31], 0.02, ink);
  }
}
// Returning to a room should reveal a different piece of the story.
function tabletop(g: Camera, s: DirectedShot, t: number) {
  const { box, rod, ball } = g;
  if (s.set === 'kitchen') {
    if (s.variant === 0) {
      // A bowl of fruit on the counter.
      rod([0, 0.96, 0.75], [0, 1.185, 0.75], 0.19, 0x307473, 0.371, 32);
      rod([0, 1.185, 0.75], [0, 1.207, 0.75], 0.373, cream, 0.373, 32);
      for (let j = 0; j < 7; j++) {
        const x = 0.225 * cos((j * 2 * PI) / 7),
          z = 0.75 + 0.225 * sin((j * 2 * PI) / 7);
        ball(x, 1.232, z, 0.11, 0.106, 0.109, j % 2 ? red : brass, 16);
        rod([x, 1.33, z], [x + 0.019, 1.388, z], 0.009, wood);
      }
      ball(0, 1.304, 0.75, 0.127, 0.126, 0.128, leaf, 16);
      cup(g, -0.625, 0.955, 0.81);
    } else {
      // An unoccupied place at breakfast, steam rising from the cup.
      cup(g, 0.22, 0.955, 0.86);
      for (let i = 0; i < 2; i++) {
        const line = (u: number): [number, number, number] => [
          0.196 + i * 0.046 + 0.024 * sin(u * 8 - 12 * t + i),
          1.13 + 0.24 * u,
          0.86,
        ];
        for (let j = 0; j < 14; j++) rod(line(j / 14), line((j + 1) / 14), 0.006 - j * 0.00036, 0xffead8);
      }
      rod([-0.215, 0.955, 0.8], [-0.215, 0.982, 0.8], 0.219, cream, 0.224, 28);
      box(-0.216, 1.007, 0.8, 0.207, 0.051, 0.165, oak, 0.24);
      box(-0.236, 1.051, 0.827, 0.212, 0.048, 0.17, brass, -0.115);
    }
    return true;
  }
  if (s.set === 'home') {
    // A key left on the partly signed papers.
    papers(g, 0, 0.96, 0.771);
    for (let i = 0; i < 24; i++) {
      const point = (j: number): [number, number, number] => [
        -0.135 + 0.071 * cos((j * PI) / 12),
        1.001,
        0.761 + 0.071 * sin((j * PI) / 12),
      ];
      rod(point(i), point(i + 1), 0.014, brass);
    }
    rod([-0.071, 1.001, 0.761], [0.195, 1.001, 0.761], 0.015, brass);
    for (const x of [0.115, 0.172]) box(x, 1.001, 0.799, 0.027, 0.027, 0.075, brass);
    return true;
  }
  if (s.set === 'library' && s.variant !== 0) {
    if (s.variant === 1) {
      // A photograph in a brass frame.
      box(0, 1.247, 0.739, 0.807, 0.586, 0.056, brass);
      box(0, 1.247, 0.771, 0.742, 0.524, 0.02, cream);
      box(0, 1.247, 0.789, 0.675, 0.456, 0.012, 0x86abbb);
      ball(0.175, 1.365, 0.804, 0.064, 0.064, 0.01, 0xffdf91);
      for (let i = 0; i < 3; i++)
        ball(
          -0.175 + i * 0.17,
          1.158,
          0.821 + i * 0.009,
          0.16,
          0.096 + (i % 2) * 0.043,
          0.015,
          i === 0 ? 0x38666a : leaf,
        );
      box(0, 1.059, 0.86, 0.676, 0.08, 0.03, 0x466456);
    } else {
      book(g, 0, 1.009, 0.731, ink, 1.7);
      for (const side of [-1, 1]) {
        box(side * 0.211, 1.151, 0.743, 0.453, 0.119, 0.489, cream);
        for (let j = 0; j < 6; j++) box(side * 0.211, 1.216, 0.584 + j * 0.056, 0.327, 0.006, 0.013, wood);
      }
    }
    return true;
  }
  return false;
}

function furniture(g: Camera, s: DirectedShot, t: number) {
  const { box, ball, rod } = g,
    set = s.set;
  const color = has(set, 'kitchen', 'cafe') ? 0xe0c5a4 : has(set, 'office', 'bank', 'news') ? 0x486373 : oak;
  box(0, 0.895, 0.745, 4.31, 0.118, 0.83, color);
  box(0, 0.656, 0.799, 4.106, 0.42, 0.576, has(set, 'warehouse', 'cellar', 'auction') ? wood : schemes[set]);
  box(0, 0.811, 1.093, 4.157, 0.019, 0.031, brass);
  for (const d of [-1, 1]) box(1.879 * d, 0.466, 0.744, 0.131, 0.932, 0.243, wood);
  if (set === 'hall' && s.action === 'empty') {
    for (let j = -2; j <= 2; j++) {
      const x = j * 0.654;
      rod([x, 0.956, 0.975], [x, 0.981, 0.975], 0.206, cream, 0.201, 20);
      cup(g, x + 0.148, 0.957, 0.533);
      if (j % 2 === 0) {
        rod([x - 0.18, 0.964, 0.498], [x - 0.18, 1.378, 0.498], 0.033, cream);
        ball(x - 0.18, 1.41 + 0.013 * sin(t * 42 + j), 0.498, 0.027, 0.06, 0.029, 0xffbc4b);
      }
    }
    return;
  }
  if (s.action === 'empty' && tabletop(g, s, t)) return;
  if (s.action === 'dossier' || s.action === 'empty') {
    if (s.action === 'dossier') {
      papers(g, 0, 0.975, 0.879);
      book(g, -0.584, 0.998, 0.742, 0x993937);
      rod([0.18 + 0.11 * sin(t * 5), 0.991, 0.919], [0.365 + 0.11 * sin(t * 5), 1.086, 0.59], 0.016, ink);
    } else if (s.wineStory && has(set, 'cellar', 'shop', 'kitchen', 'cafe', 'hall', 'home')) {
      for (let j = -1; j <= 1; j++) bottle(g, 0.307 * j, 0.964, 0.788, 1.05 + 0.136 * cos(j * 4), j === 1);
    } else if (has(set, 'auction', 'court')) {
      box(0, 1.006, 0.793, 0.78, 0.089, 0.469, wood);
      rod([-0.181, 1.168, 0.742], [0.456, 1.236, 0.751], 0.051, wood, 0.063);
      rod([-0.182, 1.054, 0.741], [-0.204, 1.356, 0.744], 0.12, wood, 0.123);
      rod([-0.191, 1.169, 0.746], [-0.196, 1.226, 0.746], 0.128, brass, 0.128);
    } else {
      for (let j = 0; j < 3; j++) book(g, -0.193, 0.999 + 0.112 * j, 0.699, [red, ink, wood][j], 1.2);
      cup(g, 0.281, 0.957, 0.877);
    }
  }
  if (set === 'warehouse' || s.action === 'cargo') {
    for (let j = 0; j < 3; j++) crate(g, 1.39 + j * 0.252, 1.175 + 0.438 * j, 0.817);
    if (!s.cast) for (let j = -1; j <= 1; j++) crate(g, j * 0.743, 1.18, 0.744);
  } else if (has(set, 'news', 'office', 'school', 'archive', 'desk', 'court', 'library', 'bank')) {
    for (let j = 0; j < 3; j++) book(g, -1.19, 0.999 + 0.111 * j, 0.766, [red, ink, wood][j]);
    cup(g, 1.175, 0.957, 0.718);
  } else {
    if (s.wineStory && has(set, 'shop', 'cellar', 'cafe', 'kitchen')) bottle(g, -1.16, 0.96, 0.731, 1.03, true);
    else cup(g, -1.155, 0.957, 0.769);
    rod([1.203, 0.954, 0.719], [1.203, 1.236, 0.719], 0.125, 0x2d6462, 0.078);
    for (let j = -2; j <= 2; j++) {
      const p = 1.203 + j * 0.086,
        h = 1.69 - 0.041 * abs(j);
      rod([1.203, 1.212, 0.719], [p, h, 0.719], 0.013, leaf);
      ball(p, h, 0.719, 0.073, 0.077, 0.074, j % 2 ? red : brass, 10);
    }
  }
}
// The narrator's exact phrase is the only source for the corner caption.
async function caption(text: string) {
  if (!text) return;
  const { info, data } = await sharp({
    text: {
      text:
        '<span foreground="#ffdf9e">' +
        text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') +
        '</span>',
      font: 'Inter ExtraBold 44',
      fontfile: join(process.cwd(), 'src/lib/server/fonts/inter/Inter-ExtraBold.ttf'),
      rgba: true,
    },
  })
    .resize({ width: 456, height: 58, fit: 'inside', withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return (pixels: Buffer, t: number) => {
    const fade = min(1, t * 8, (1 - t) * 6);
    const right = info.width + 136;
    for (let y = 0; y < 168; y++)
      for (let x = 0; x < right; x++) {
        const p = (y * width + x) * 3;
        const k = 1 - 0.76 * fade * min(1, (right - x) / 72) * min(1, (168 - y) / 58);
        for (let c = 0; c < 3; c++) pixels[p + c] *= k;
      }
    for (let y = 0; y < info.height; y++)
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4,
          p = ((y + 56) * width + x + 58) * 3;
        const a = (fade * data[i + 3]) / 255;
        for (let c = 0; c < 3; c++) pixels[p + c] = a * data[i + c] + (1 - a) * pixels[p + c];
      }
  };
}
export async function theatre(shot: DirectedShot, proof = false) {
  if (shot.insert) return insertCamera(shot, shot.insert, proof);
  if (shot.action === 'detail') return documentaryStage(shot);
  const { action, set, lens, variant: v } = shot;
  const outside = has(set, 'town', 'land', 'road', 'farm', 'orchard', 'site') || action === 'arrive';
  const sky = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    const k = Math.min(1, y / 425);
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 3;
      const sun = Math.exp(-((x - 934) ** 2 + (y - 121) ** 2) / 90330);
      sky[o] = min(255, 83 + 146 * k + 114 * sun);
      sky[o + 1] = min(255, 138 + 82 * k + 59 * sun);
      sky[o + 2] = 175 + 24 * k;
    }
  }
  // Wide side angles may look past the back wall. Extend its studio colour
  // behind the set instead of exposing the outdoor sky.
  if (!outside) {
    const color = schemes[set];
    sky.fill(Buffer.from([color >> 16, (color >> 8) & 255, color & 255]));
  }
  const g = camera(await studioHead(), sky);
  const title = await caption(shot.emphasis);
  const duo = action === 'listen' || action === 'brief';
  const wide = action === 'arrive' || action === 'travel' || action === 'panorama' || action === 'skyline';
  const dir = shot.seed % 2 ? 1 : -1;
  const role =
    (
      {
        bid: 2,
        inspect: 0,
        pack: 2,
        read: 3,
        serve: 1,
        sample: 0,
        price: 4,
        call: 1,
        write: 0,
        brief: 5,
        file: 4,
        listen: 3,
        sign: 5,
        teach: 3,
        make: 2,
        pick: 1,
        survey: 4,
      } as Partial<Record<string, number>>
    )[action] ?? 0;
  return (f: number) => {
    const t = (f - shot.start) / max(1, shot.end - shot.start - 1),
      u = t * t * (3 - 2 * t);
    if (shot.forest) {
      const pixels = forestStage(g,shot,t);
      title?.(pixels,t);
      return pixels;
    }
    const pan = (u - 0.5) * dir,
      angle = (lens === 3 ? 0.56 : 0.24) * pan + (wide ? 0.234 : 0.166) * (v - 1);
    const radius =
      action === 'pack'
        ? 4.36
        : action === 'bid'
          ? 3.49
          : wide
            ? action === 'arrive'
              ? 6.29
              : action === 'panorama'
                ? 5.27
                : 6.48
            : action === 'dossier'
              ? 1.94
              : shot.cast
                ? duo
                  ? [3.65, 2.73, 3.21, 3.39][lens]
                  : [3.27, 1.91, 2.65, 2.48][lens]
                : [3.06, 2.1, 2.86, 2.54][lens];
    const tilt = wide
      ? action === 'panorama'
        ? 0.16 + 0.116 * v
        : action === 'skyline'
          ? 0.32
          : 0.081
      : action === 'dossier'
        ? 0.747
        : lens === 2
          ? 0.328
          : 0.114;
    const focus =
      action === 'pack'
        ? 1.054
        : wide
          ? action === 'arrive'
            ? 1.52
            : 1.047
          : shot.cast
            ? action === 'bid'
              ? 1.528
              : lens === 1
                ? 1.478
                : 1.373
            : action === 'dossier'
              ? 1.021
              : 1.159;
    const ax = action === 'pack' ? (t - 0.5) * 2.13 : action === 'teach' ? 0.44 : duo ? -0.58 : dir * 0.152;
    const cx =
      action === 'pack'
        ? ax * 0.51
        : action === 'bid'
          ? 0.04
          : wide
            ? pan * 0.86
            : duo
              ? pan * 0.36
              : shot.cast
                ? ax + dir * 0.21 + 0.192 * pan
                : 0.324 * pan;
    if (shot.portrait) {
      const side = duo ? -1 : dir;
      const subject = duo ? -.58 : ax;
      if (v === 0)
        g.begin([subject + side * 0.156, 1.46, 0.207], 1.71, side * 0.71 - pan * 0.29, 0.186, 1190 - pan * 155);
      else
        g.begin(
          [subject - side * 0.093, 1.547 + 0.032 * pan, 0.128],
          1.437 + 0.106 * v,
          -side * 0.412 + pan * 0.288,
          0.051,
          1130 + pan * 156,
        );
    } else if (action === 'empty' && (set === 'home' || set === 'kitchen' || (set === 'library' && v !== 0))) {
      const top = set === 'home' || (set === 'library' && v === 2);
      g.begin(
        [pan * 0.132, top ? 1.07 : 1.211, 0.756],
        set === 'home' ? 0.892 : 1.404,
        pan * 0.413,
        top ? 1.112 : 0.24,
        1080 + 100 * pan,
      );
    } else if (action === 'arrive' && shot.reframed) {
      // A return visit can move from an establishing view to the entrance,
      // roof line or a side track while preserving the building itself.
      g.begin(
        [pan * (lens === 3 ? 1.98 : 0.48), lens === 1 ? 1.18 : 1.42, -1.01],
        [8.67, 3.38, 7.22, 5.74][lens],
        [-0.36, 0.224, 0.48, -0.505][lens] + pan * 0.21,
        [0.184, 0.048, 0.684, 0.12][lens],
        1070 + pan * 152,
      );
    } else if (action === 'bid' && v > 0) {
      g.begin(
        [ax + 0.134, 1.519, 0.119],
        v === 1 ? 2.173 : 1.98,
        (v === 1 ? 0.714 : -0.683) + pan * 0.2,
        v === 1 ? 0.354 : -0.169,
        1080 + 75 * pan,
      );
    } else if (action === 'write' && set === 'desk' && v > 0) {
      g.begin(
        [ax + 0.035 + 0.065 * pan, 1.043, 0.635],
        v === 1 ? 1.071 : 1.25,
        v === 1 ? 0.753 : -0.558,
        v === 1 ? 0.834 : 1.122,
        1070 + pan * 125,
      );
    } else if (action === 'sample' && shot.wineStory) {
      g.begin(
        [ax + 0.185, 1.483, 0.275],
        2.03 + 0.106 * v,
        pan * 0.34 + [-0.55, -0.1, 0.204][v],
        0.112,
        1110 + pan * 105,
      );
    } else
      g.begin(
        [cx, focus + 0.031 * pan, action === 'dossier' ? 0.778 : shot.cast ? 0.182 : 0.161],
        radius,
        angle,
        tilt,
        1075 + pan * (wide ? 135 : 165),
      );
    if (outside) vista(g, shot, t);
    else room(g, shot, t);
    if (!wide) {
      g.defocus(lens === 1 ? 6 : shot.cast ? 4 : 2);
      if (!['pick', 'bid', 'teach', 'pack'].includes(action)) furniture(g, shot, t);
    }
    if (action === 'pack') {
      for (const d of [-1, 1]) for (let j = 0; j < 2; j++) crate(g, d * 1.779, 0.223 + j * 0.445, 0.606);
    }
    if (shot.cast) {
      performer(g, shot, ax, 0.071, role, t);
      if (action === 'bid' && v !== 2) {
        performer(g, shot, -1.012, -0.203, 4, t, true);
        performer(g, shot, 0.967, -0.264, 0, t, true);
      }
      if (duo) performer(g, shot, 0.594, 0.04, action === 'listen' ? 2 : 0, t, true);
    }
    const pixels = g.finish([11, -8, 2][v]);
    title?.(pixels, t);
    return pixels;
  };
}
