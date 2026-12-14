import { forestDetail } from './documentary-forest-details';
import type { DirectedShot } from '../documentary-direction';
import type { Camera, V } from './documentary-camera';
import { performer, sapling } from './documentary-company';
const { sin, cos, PI } = Math;

export function forestStage(g: Camera, s: DirectedShot, t: number) {
  const { box, ball, rod } = g;
  const { forest: k, variant: v, lens } = s;
  const u = t * t * (3 - 2 * t),
    pan = (u - 0.5) * (s.seed % 2 ? 1 : -1);
  if (k) {
    const detail = forestDetail(g, k, t, pan);
    if (detail) return detail;
  }
  const macro = k === 'spawn' || k === 'sprout' || k === 'medal';
  const stream = k === 'spring' || k === 'spawn';
  const park = k === 'park' || k === 'bench' || k === 'gathering' || k === 'fence' || k === 'vigil';
  const y = macro
    ? k === 'spawn'
      ? 0.064
      : 0.28
    : stream
      ? 0.21
      : s.cast
        ? 1.33
        : k === 'grove'
          ? 1.53
          : k === 'stump' || k === 'log' || k === 'seedlings'
            ? 0.47
            : 1.07;
  const radius =
    (macro ? 1.12 : s.cast ? (k === 'gathering' ? 3.35 : 2.17) : stream || y < 0.5 ? 3.16 : 5.35) *
    [1.14, 0.91, 1.03, 0.99][lens];
  g.begin(
    [pan * (macro ? 0.16 : s.cast ? 0.25 : 0.84), y, s.cast ? 0.21 : 0],
    radius,
    (v - 1) * 0.39 + pan * 0.47,
    stream ? 0.66 + 0.13 * lens : macro ? 0.31 : s.cast ? 0.11 : y < 0.5 ? 0.32 : 0.08 + lens * 0.055,
    1060 + pan * 177,
  );
  const moss = 0x56733c,
    bark = 0x76462a,
    iron = 0x1c4141,
    gold = 0xfbc45c;
  // Short ground tiles prevent near-plane clipping on low tracking shots.
  for (let j = -6; j <= 5; j++) for (let i = -6; i <= 6; i++) box(i, -0.084, j, 1.005, 0.16, 1.005, moss);
  for (let j = 0; j < 24; j++) {
    const x = ((j % 12) - 5.5) * 1.19 + 0.26 * sin(j * 6.7 + s.seed),
      z = -2.2 - 2.41 * (j % 2) - 0.4 * cos(j);
    const h = 2 + sin(j * 2.82 + v) ** 2 * 2.4;
    if (park && j % 2) {
      box(x, 1.1, z, 1.08, h * 1.45, 0.65, 0x849c9d);
      continue;
    }
    rod([x, 0, z], [x + 0.18, h, z], 0.12, bark, 0.058, 8);
    for (let d = -1; d <= 1; d++) {
      const end: V = [x + d * 0.46, h + 0.2 * cos(d * 3), z];
      rod([x, h * 0.52, z], end, 0.067, bark, 0.025, 7);
      ball(end[0] + sin(t * 5 + j) * 0.055, end[1], z, 0.91, 0.77, 0.79, [0x265849, 0x758c32, 0x3c7638][d + 1], 10);
    }
  }
  for (let j = -6; j <= 4; j++) {
    if (stream) box(0, 0.01, j, 1.92, 0.024, 1.002, 0x307e81);
    else {
      const x = k === 'trail' ? 0.31 * sin(j * 1.3) : 0;
      box(x, 0.002, j, k === 'trail' ? 1.34 : 2.07, 0.012, 1.004, 0xb67d4b);
      for (const d of [-1, 1]) {
        const a = d * (1.17 + 0.22 * cos(j + v));
        ball(a, 0.021, j, 0.27, 0.026, 0.213, 0x445832, 8);
        for (let b = -2; b <= 2; b++)
          rod(
            [a, 0.02, j],
            [a + 0.055 * b, 0.123 + 0.14 * cos(b + j) ** 2, j + 0.06 * sin(b)],
            0.032,
            0x849c40,
            0.003,
            6,
          );
      }
    }
  }
  g.defocus(macro ? 7 : s.cast ? 5 : 2);
  if (stream) {
    for (let j = 0; j < 42; j++) {
      const a = sin(j * 8 + 0.35) * 0.86,
        z = ((j * 0.731 + 1.07 * t) % 3) - 1.5;
      ball(a, 0.024, z, 0.022 + 0.063 * sin(j) ** 2, 0.002, 0.009, j % 3 ? 0x86c8bd : 0xffe7ac, 8);
      const d = j % 2 ? 1 : -1;
      ball(d * (0.94 + 0.17 * sin(j * 2)), 0.045, j * 0.135 - 2.8, 0.22, 0.14, 0.24, j % 3 ? 0x665849 : 0x88806c, 10);
    }
    for (const d of [-1, 1])
      for (let i = 0; i < 6; i++) sapling(g, d * 1.02, 0, i * 0.56 - 1.54, t, 0.36 + 0.34 * cos(i) ** 2);
    if (k === 'spawn') {
      for (let j = 0; j < 18; j++) {
        const x = (j - 8) * 0.038,
          z = 0.075 * sin(j * 0.42 + t) + 0.055;
        ball(x, 0.043, z, 0.023, 0.02, 0.024, 0xb2c9ab, 10);
        ball(x, 0.058, z + 0.007, 0.012, 0.011, 0.012, 0x253632, 8);
      }
      for (let j = 0; j < 4; j++) {
        const x = -0.62 + 1.1 * t + 0.112 * j,
          z = 0.21 * cos(j * 4 + t * 3);
        ball(x, 0.043, z, 0.041, 0.015, 0.024, 0x242327);
        rod([x, 0.04, z], [x - 0.118, 0.045, z + 0.023 * sin(t * 67 + j)], 0.015, 0x20272b, 0.001, 8);
      }
    }
  } else if (k === 'trail') {
    for (const d of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const x = d * (1.18 + 0.28 * sin(j * 7 + v)),
          z = 0.98 - j * 0.84;
        rod([x, 0, z], [x + d * 0.17, 3.74, z], 0.107, bark, 0.067, 10);
        ball(x + 0.11 * d, 2.62 + 0.29 * cos(j), z, 0.86, 0.62, 0.69, j % 2 ? 0x578d33 : 0x285f43);
        sapling(g, x, 0.02, z, t, 0.47 + 0.19 * sin(j));
      }
  } else if (k === 'gate' || k === 'fence') {
    for (const d of [-1, 1]) {
      box(d * 1.43, 1, 0, 0.18, 2.1, 0.18, bark);
      for (const h of [0.33, 1.47]) box(d * 3.17, h, 0, 3.39, 0.12, 0.11, bark);
      const angle = s.opened ? 1.39 : 0;
      for (let j = 0; j <= 12; j++) {
        const a = j * 0.111;
        box(
          d * (1.403 - a * cos(angle)),
          0.868,
          -a * sin(angle),
          k === 'gate' ? 0.038 : 0.113,
          1.62,
          0.048,
          k === 'gate' ? iron : j % 2 ? 0x81989a : 0x697c85,
          d * -angle,
        );
      }
      for (const h of [0.2, 1.54])
        rod([d * 1.41, h, 0], [d * (1.41 - 1.36 * cos(angle)), h, -1.36 * sin(angle)], 0.043, iron);
    }
    if (!s.opened && k === 'gate') box(0, 0.96, 0.075, 0.21, 0.148, 0.063, gold);
  } else if (k === 'grove' || k === 'stump' || k === 'log') {
    for (let j = 0; j < 9; j++) {
      const a = (j * PI * 2) / 9;
      if (k === 'log') {
        const x = ((j % 3) - 1) * 0.337,
          h = 0.17 + Math.floor(j / 3) * 0.31;
        rod([x, h, -0.63], [x, h, 0.67], 0.164, bark, 0.16, 12);
        ball(x, h, 0.676, 0.144, 0.144, 0.009, 0xeab777, 12);
      } else {
        rod([0, 0.19, 0], [1.23 * sin(a), 0.03, 1.23 * cos(a)], 0.22, bark, 0.02, 10);
        if (k === 'grove') {
          const top: V = [1.44 * sin(a), 2.89 + 0.58 * sin(a * 6), 1.44 * cos(a)];
          rod([0, 1.31, 0], top, 0.215, bark, 0.063);
          ball(...top, 1.37, 0.99, 1.23, j % 2 ? 0x497531 : 0x83a23f);
        }
      }
    }
    if (k !== 'log') {
      rod([0, 0, 0], [0, k === 'grove' ? 3 : 0.59, 0], 0.51, bark, 0.32, 24);
      if (k === 'stump') ball(0, 0.59, 0, 0.305, 0.009, 0.305, 0xebbc77, 24);
    }
  } else if (k === 'nursery' || k === 'gathering') {
    if (k === 'nursery') performer(g, s, 0, 0.03, 1, t);
    else {
      performer(g, s, -0.57, 0.03, 4, t);
      performer(g, s, 0.57, 0, 1, t, true);
    }
  } else if (k === 'sprout' || k === 'seedlings') {
    const n = macro ? 0 : 3;
    for (let i = -n; i <= n; i++)
      for (let j = 0; j <= (macro ? 0 : 3); j++) {
        const x = i * 0.478,
          z = -j * 0.57;
        ball(x + 0.051, 0.012, z, 0.188, 0.006, 0.139, 0x745334, 10);
        rod([x, 0, z], [x, 0.178, z], 0.117, 0xaf5531, 0.159, 16);
        rod([x, 0.178, z], [x, 0.2, z], 0.168, 0xe29659, 0.17, 16);
        ball(x, 0.2, z, 0.156, 0.017, 0.156, 0x573926);
        sapling(g, x, 0.21, z, t, macro ? 0.034 + 0.36 * u : 0.19 + 0.33 * cos(i + j * 8) ** 2);
      }
  } else if (k === 'medal') {
    const a = pan * 1.65;
    rod([-0.01 * sin(a), 0.296, -0.01 * cos(a)], [0.03 * sin(a), 0.296, 0.03 * cos(a)], 0.24, gold, 0.24, 40);
    for (let j = 0; j < 32; j++) {
      const x = 0.208 * sin((j * PI) / 16);
      ball(
        x * cos(a) + 0.034 * sin(a),
        0.296 + 0.208 * cos((j * PI) / 16),
        0.034 * cos(a) - x * sin(a),
        0.008,
        0.008,
        0.008,
        0xffecab,
        8,
      );
    }
    sapling(g, 0, 0.145, 0.057, t, 0.246);
  } else {
    if (k === 'vigil') {
      for (const d of [-1, 1]) {
        rod([d * 1.24, 0, -0.4], [0, 1.84, -0.4], 0.038, bark);
        box(d * 0.647, 0.916, -1.2, 1.52, 2.26, 0.053, 0xefdca4, (d * PI) / 2, -0.604);
      }
      for (let j = 0; j < 4; j++) box(0.32, 0.082 + j * 0.106, 0.27, 1.25, 0.106, 0.68, j % 2 ? 0x994436 : gold);
    } else {
      for (const d of [-1, 1]) box(d * 0.806, 0.31, 0, 0.11, 0.62, 0.49, iron);
      for (let j = 0; j < 4; j++) box(0, 0.64 + j * 0.152, -0.23, 2.02, 0.113, 0.089, bark);
      box(0, 0.62, 0.04, 2.02, 0.11, 0.58, bark);
      if (k === 'park') for (const d of [-1, 1]) sapling(g, d * 1.62, 0.01, 0, t, 1.31);
    }
  }
  return g.finish([9, 2, -6][v]);
}
