import type { ForestView } from '../documentary-forest';
import type { Camera, V } from './documentary-camera';
import { sapling } from './documentary-company';
const { sin, cos, PI } = Math;
const clay = 0xa65230,
  soil = 0x714830,
  mint = 0x83cfc5,
  water = 0x337d80,
  ink = 0x193746,
  cream = 0xffedca;

// Short tableaux for concrete verbs and close-ups between wide forest shots.
// All motion uses the shot clock so a new worker lease never restarts it.
export function forestDetail(g: Camera, k: ForestView, t: number, pan: number) {
  const { box, rod, ball } = g;
  function ground(c: number) {
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 3; j++) box(i, -0.061, j, 1.002, 0.12, 1.002, c);
  }
  function flame(x: number, y: number, z: number, r: number) {
    const a = sin(40 * t + 47 * x),
      h = r * (2.7 + 0.36 * cos(49 * t + 26 * z));
    ball(x, y + r, z, r, r, r, 0xff9725);
    rod([x, y + r, z], [x + 0.44 * r * a, y + h, z], r, 0xff9a28, 0.001, 12);
    ball(x, y + 0.74 * r, z + 0.56 * r, 0.6 * r, 0.9 * r, 0.54 * r, 0xffed81);
  }
  if (k === 'ward') {
    g.begin([pan * 0.5, 0.91, 0], 3.6, -0.36 + pan * 0.38, 0.19, 1080);
    ground(0x636668);
    box(0, 1.45, -1.6, 8, 3, 0.18, 0x7faca7);
    box(1, 1.85, -1.48, 1.66, 1.8, 0.06, 0xffe3a4);
    for (let i = -1; i <= 1; i++) box(1 + i * 0.81, 1.85, -1.42, 0.063, 1.82, 0.08, cream);
    box(1, 1.85, -1.42, 1.66, 0.047, 0.08, cream);
    for (let i = 0; i < 9; i++)
      box(1.51 + i * 0.092, 1.71, -1.24 + 0.05 * sin(i * 3 + t * 3), 0.13, 2.34, 0.11, i % 2 ? 0x80b5b4 : 0xa6cec2);
    g.defocus(4);
    for (const d of [-1, 1]) {
      const h = d < 0 ? 1.24 : 0.91;
      for (const a of [-1, 1]) {
        const x = d * 1.04,
          z = a * 0.51;
        rod([x, 0.08, z], [x, h, z], 0.031, cream);
        ball(x, 0.081, z, 0.081, 0.079, 0.038, ink);
      }
      for (const y of [0.48, h]) rod([d * 1.04, y, -0.52], [d * 1.04, y, 0.52], 0.032, cream);
      for (let i = -2; i <= 2; i++) rod([d * 1.04, 0.55, i * 0.17], [d * 1.04, h, i * 0.17], 0.014, cream);
    }
    box(0, 0.54, 0, 2.08, 0.12, 1.04, ink);
    box(0, 0.676, 0, 2.04, 0.171, 1.04, cream);
    ball(-0.73, 0.817, 0, 0.304, 0.12, 0.47, 0xfff9e8);
    box(0.35, 0.757, 0, 1.36, 0.156, 1.08, 0x328585);
    box(-0.24, 0.775, 0, 0.22, 0.165, 1.09, 0x83c9b9);
    return g.finish(-8);
  }
  if (k === 'candle' || k === 'hearth' || k === 'seeds') {
    const small = k === 'seeds',
      night = k === 'candle';
    g.begin(
      [0.15 * pan, small ? 0.07 : 0.354, 0],
      small ? 1.18 : 1.56,
      0.29 * pan,
      small ? 0.95 : night ? 0.09 : 0.28,
      1100 + 99 * pan,
    );
    ground(night ? 0x433539 : small ? 0xa86940 : 0x604d40);
    box(0, 0.8, -1, 6, 2, 0.15, night ? 0x182837 : 0x724336);
    if (small || night) for (let j = -7; j <= 7; j++) box(0, 0.001, j * 0.18, 4, 0.004, 0.008, 0x442422);
    g.defocus(4);
    if (night) {
      for (const [x, z, h] of [
        [-0.4, -0.16, 0.29],
        [0.36, -0.3, 0.47],
        [0, 0, 0.62],
      ]) {
        ball(x, 0.03, z, 0.152, 0.037, 0.152, 0xc79149);
        rod([x, 0.05, z], [x, h, z], 0.081, cream, 0.078, 24);
        rod([x, h, z], [x, h + 0.04, z], 0.006, ink);
        flame(x, h + 0.029, z, 0.038);
      }
    } else if (small) {
      for (const d of [-1, 1]) {
        const x = d * 0.249;
        rod([x, 0, 0], [x, 0.108, 0], 0.145, d < 0 ? clay : water, 0.201, 32);
        ball(x, 0.114, 0, 0.207, 0.033, 0.207, cream, 24);
        ball(x, 0.133, 0, 0.193, 0.028, 0.193, soil, 24);
        for (let i = 0; i < 101; i++) {
          const r = 0.0176 * Math.sqrt(i),
            a = i * 2.4;
          const y = 0.214 - r * 0.31 + (i > 96 ? 0.28 * Math.max(0, 1 - (i - 96) * 0.13 - 1.39 * t) ** 2 : 0);
          ball(
            x + r * cos(a),
            y,
            r * sin(a),
            0.021,
            0.015,
            d === 1 ? 0.014 : 0.019,
            d === 1 ? (i % 3 ? 0x9d3933 : 0x76352b) : i % 2 ? 0xffcb43 : 0xf39d23,
            8,
          );
        }
      }
    } else {
      for (let i = 0; i < 7; i++) {
        const a = (i * 2 * PI) / 7;
        rod([0, 0.065, 0], [0.57 * sin(a), 0.063, 0.57 * cos(a)], 0.06, soil, 0.055, 10);
        flame(0.148 * sin(a), 0.11, 0.148 * cos(a), 0.077);
      }
      for (const d of [-1, 1]) {
        ball(d * 0.28, 0.16, 0, 0.131, 0.176, 0.17, 0x55443e);
        box(d * 0.365, 0.485, 0, 0.17, 0.05, 0.15, ink);
      }
      ball(0, 0.41, 0, 0.321, 0.194, 0.321, ink, 24);
      rod([0, 0.417, 0], [0, 0.557, 0], 0.321, ink, 0.334, 32);
      ball(0, 0.562, 0, 0.348, 0.061, 0.348, 0x97a7a5, 24);
      rod([0, 0.6, 0], [0, 0.663, 0], 0.04, ink, 0.057, 18);
    }
    return g.finish(10);
  }
  if (k === 'fields') {
    g.begin([pan * 1.5, 0, 0], 6.55, 0.39 + pan * 0.22, 0.82, 1110);
    ground(0x885331);
    for (let d = -2; d <= 2; d++) {
      for (let j = -3; j <= 3; j++)
        box(d * 2, 0.015, j, 1.86, 0.035, 1.01, [0xbba649, 0x87a047, 0x5d873c][(d + 2) % 3]);
      for (let i = -10; i <= 10; i++) {
        const z = i * 0.33,
          x = d * 2 + 1;
        rod([x, 0, z], [x, 0.33, z], 0.025, soil);
        ball(x + 0.021 * sin(i + 4 * t), 0.345, z, 0.167, 0.198 + 0.063 * sin(i), 0.17, i % 2 ? 0x245a38 : 0x316838, 8);
      }
      for (let j = -3; j <= 3; j++) box(d * 2 + 0.23 * j, 0.043, 0, 0.036, 0.021, 6.99, 0x768937);
    }
    return g.finish(7);
  }
  if (k === 'fruit' || k === 'blossoms') {
    g.begin([0.16 * pan, 0.35, 0], 1.38, -0.47 * pan, 0.07, 1110 + pan * 106);
    for (let i = 0; i < 42; i++)
      ball(1.4 * cos(i * 1.3), 0.3 + sin(i), -1.31, 0.54, 0.51, 0.42, [0x3d6b39, 0x828f36, 0x295843][i % 3], 10);
    g.defocus(8);
    rod([-1, 0.47, 0], [1, 0.74, 0], 0.059, soil, 0.021);
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.269,
        y = 0.336 + i * 0.038 + 0.071 * sin(i * 3.7),
        z = 0.084 * cos(4 * i) + 0.019 * sin(i + t * 6);
      rod([x, 0.606 + 0.036 * i, 0], [x, y, z], 0.009, soil, 0.004);
      for (const d of [-1, 1]) ball(x + d * 0.074, y + 0.138, z, 0.099, 0.031, 0.042, d < 0 ? 0x658933 : 0x2e6537);
      if (k === 'fruit') ball(x, y, z, 0.113, 0.118, 0.111, i % 2 ? 0xe09123 : 0xf6b932, 20);
      else {
        for (let j = 0; j < 7; j++)
          ball(
            x + 0.066 * sin((j * 2 * PI) / 7),
            y + 0.059 * cos((j * 2 * PI) / 7),
            z,
            0.049,
            0.05,
            0.037,
            j % 2 ? 0xe34a1e : 0xff6e28,
          );
        ball(x, y, z + 0.034, 0.039, 0.038, 0.026, 0xffbe41);
      }
    }
    return g.finish(7);
  }
  if (k === 'tadpoles' || k === 'dry') {
    const wet = k === 'tadpoles';
    g.begin([0.35 * pan, 0.08, 0], wet ? 1.27 : 3.31, pan * 0.46, wet ? 0.93 : 0.64, 1080);
    ground(wet ? 0x699390 : 0xba8b55);
    for (let i = 0; i < 72; i++) {
      const x = sin(i * 3.79) * 1.94,
        z = cos(i * 7) * 1.47,
        r = 0.039 + 0.081 * sin(i) ** 2;
      ball(x, 0.001, z, r, r * 0.42, r * 0.81, [0x797467, 0x786046, 0x988f78][i % 3], 9);
      if (!wet) rod([x, 0.004, z], [x + 0.205, 0.004, z + 0.16 * sin(i)], 0.012, soil, 0.002);
    }
    for (const d of [-1, 1])
      for (let i = -6; i <= 6; i++)
        ball(
          d * (0.96 + 0.136 * sin(i * 5)) + 0.22 * sin(i * 0.67),
          0.036,
          i * 0.28,
          0.18 + 0.09 * cos(i * 8),
          0.095 + 0.05 * cos(i * 9),
          0.197,
          i % 3 ? 0x7a5d3c : 0x887965,
          10,
        );
    g.defocus(wet ? 2 : 1);
    if (wet)
      for (let i = 0; i < 6; i++) {
        const x = -0.71 + t * 1.3 + 0.21 * cos(i * 5) + 0.073 * sin(i * 4 + 9 * t),
          z = (i - 2.5) * 0.125 + 0.041 * sin(t * 8 + i);
        ball(x, 0.097, z, 0.043, 0.023, 0.029, 0x172c34);
        ball(x + 0.018, 0.114, z + 0.011, 0.005, 0.005, 0.005, mint);
        let p: V = [x, 0.094, z];
        for (let j = 1; j <= 6; j++) {
          const q: V = [x - 0.028 * j, 0.094, z + 0.006 * j * sin(49 * t + i - j * 0.74)];
          rod(p, q, 0.003 * (7 - j), ink, 0.003 * (6.1 - j), 7);
          p = q;
        }
      }
    return g.finish(wet ? -6 : 9);
  }
  if (k === 'watering' || k === 'rain' || k === 'bucket' || k === 'water') {
    const pail = k === 'water' || k === 'bucket',
      rain = k === 'rain';
    g.begin(
      [pan * 0.12, 0.293, 0],
      pail ? 1.32 : rain ? 0.91 : 1.48,
      0.43 * pan,
      pail ? 0.44 : rain ? 0.47 : 0.16,
      1050 + 78 * pan,
    );
    ground(k === 'bucket' ? water : rain ? 0x50392c : soil);
    for (let i = 0; i < 32; i++) {
      const x = 1.58 * sin(i * 5),
        z = -1.19 - 0.4 * cos(i * 8);
      sapling(g, x, 0, z, t, 0.76 + 0.35 * sin(i));
      ball(x, 0.012, z, 0.24, 0.084, 0.19, soil);
    }
    g.defocus(6);
    if (pail) {
      const color = k === 'bucket' ? 0x779ca2 : clay;
      rod([0, 0, 0], [0, 0.311, 0], 0.186, color, 0.233, 24);
      rod([0, 0.29, 0], [0, 0.321, 0], 0.241, cream, 0.241, 24);
      ball(0, 0.318, 0, 0.224, 0.019, 0.224, water, 24);
      for (let i = 0; i < 24; i++) {
        const a = (PI * i) / 12;
        ball(0.156 * cos(a), 0.332, 0.156 * sin(a), 0.024, 0.003, 0.006, mint, 8);
      }
      if (k === 'water') sapling(g, 0, 0.325, 0, t, 0.357 - 0.091 * t);
      else
        for (let i = 0; i < 18; i++) {
          const edge = (j: number): V => [0.235 * cos((PI * j) / 18), 0.277 + 0.27 * sin((PI * j) / 18), 0];
          rod(edge(i), edge(i + 1), 0.011, ink);
        }
    } else {
      sapling(g, 0, 0.01, 0, t, rain ? 0.13 + 0.31 * t : 0.36);
      if (rain) {
        for (let i = 0; i < 236; i++) {
          const x = 0.85 * sin(i * 13.67),
            z = 0.49 * cos(i * 3.04),
            y = (i * 0.751 + 6 * (1 - t)) % 1;
          rod([x, y, z], [x + 0.006, y + 0.048, z], 0.0018, mint);
        }
      } else {
        rod([0.98, 0.664, 0], [0.21, 0.57, 0], 0.072, water, 0.037, 18);
        rod([0.21, 0.57, 0], [0.16, 0.49, 0], 0.04, water, 0.098, 18);
        for (let i = 0; i < 44; i++) {
          const f = (t * 7 + i * 0.211) % 1;
          ball(0.16 + 0.077 * cos(i) - 0.19 * f, 0.492 - 0.48 * f * f, 0.079 * sin(i), 0.006, 0.012, 0.006, mint, 8);
        }
      }
    }
    return g.finish(rain ? -9 : 3);
  }
}
