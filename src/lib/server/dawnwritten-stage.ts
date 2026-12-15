// A small CPU depth renderer for the vertical stage. Coordinates use a 360 × 640
// view at unit zoom. Positive Z faces the camera. All geometry is local.
import { join } from 'node:path';
import { acting, bendArm, type Performance } from './dawnwritten-acting';
import { portraitPainter } from './dawnwritten-portrait';
import { filmProfiles, type FilmProfile } from './dawnwritten-profile';
import sharp from 'sharp';
import type { FilmPlan, FilmShot, FilmStyle } from '../dawnwritten-story';

export const { width, height } = filmProfiles.kopiSore;
type Point = [number, number, number];
const { sin, cos, sqrt, min, max, PI } = Math;
const ease = (v: number) => {
  const t = min(1, max(0, v));
  return t * t * (3 - 2 * t);
};
const skin = { bronze: 0xc27a52, brown: 0x995336, peach: 0xf4ad81 };
const fabric = { copper: 0xce532e, teal: 0x097879, plum: 0x8c3956, blue: 0x3558a0 };
const gold = 0xffc653,
  ink = 0x271625,
  cream = 0xffebc6,
  red = 0xb32a3b;

// Warm left key, cool rim, glossy highlights. Cache the unit hemisphere to
// avoid recomputing the lighting equations for every fragment in every frame.
const size = 256;
const normal = new Float32Array(size * size);
const diffuse = new Float32Array(normal.length),
  rim = diffuse.slice(),
  shine = rim.slice();
for (let i = 0; i < normal.length; i++) {
  const x = ((i % size) - 127.5) / 128,
    y = ((i >> 8) - 127.5) / 128,
    z = sqrt(max(0, 1 - x * x - y * y));
  normal[i] = z;
  diffuse[i] = 0.48 + 0.65 * max(0, -0.59 * x - 0.62 * y + 0.52 * z + 0.19);
  rim[i] = max(0, 0.93 * x - 0.36 * y - 0.54 * z) ** 2;
  shine[i] = max(0, -0.34 * x - 0.35 * y + 0.87 * z) ** 48;
}

export async function createStage(
  plan: FilmPlan,
  style: FilmStyle,
  index: number,
  profile: FilmProfile = 'kopiSore',
) {
  const { width, height, fps } = filmProfiles[profile];
  const enhanced = profile === 'kopiSore';
  const shot = plan.shots[index],
    warm = style === 'amber',
    rain = style === 'rain';
  const cafe = enhanced && plan.shots[0].place === 'shop';
  const backdrop = await scenery(shot, style, index, width, height);
  const caption = await lettering(shot.caption, width);
  const reaction =
    enhanced &&
    shot.action === 'offer' &&
    shot.actor === 'both' &&
    shot.camera !== 'wide' &&
    shot.camera !== 'detail'
      ? await sharp(backdrop, { raw: { width, height, channels: 3 } })
          .extract({ left: 420, top: 191, width: 660, height: 1174 })
          .resize(width, height)
          .blur(5)
          .raw()
          .toBuffer()
      : null;
  const pixels = Buffer.alloc(width * height * 3),
    depth = new Float32Array(width * height);
  let zoom = 1,
    cx = 0,
    cy = 0;
  const portrait = portraitPainter(
    width,
    height,
    pixels,
    depth,
    ([x, y, z]) => {
      const scale = (zoom * 1250) / (1250 - z);
      return [width / 2 + (x - cx) * scale, height / 2 + (y - cy) * scale, z];
    },
    warm,
  );
  function ball([x, y, z]: Point, a: number, b: number, c: number, col: number, gloss = 0.2) {
    const scale = (zoom * 1250) / (1250 - z);
    const X = width / 2 + (x - cx) * scale,
      Y = height / 2 + (y - cy) * scale;
    const w = a * scale,
      h = b * scale;
    if (w < 0.1 || h < 0.1 || X + w < 0 || X - w >= width || Y + h < 0 || Y - h >= height) return;
    const r = col >> 16,
      g = (col >> 8) & 255,
      bl = col & 255;
    const top = max(0, Math.ceil(Y - h)),
      bottom = min(height - 1, Y + h);
    for (let j = top; j <= bottom; j++) {
      const ny = (j - Y) / h,
        guard = w * sqrt(max(0, 1 - ny * ny));
      const row = min(255, ((ny + 1) * 128) | 0) << 8;
      const end = min(width - 1, X + guard);
      for (let i = max(0, Math.ceil(X - guard)); i <= end; i++) {
        const k = row + min(255, (((i - X) / w + 1) * 128) | 0),
          at = j * width + i;
        const front = z + c * normal[k];
        if (front < depth[at]) continue;
        depth[at] = front;
        const f = diffuse[k],
          edge = rim[k],
          s = shine[k] * gloss * 245,
          p = at * 3;
        pixels[p] = min(255, r * f + s + edge * (warm ? 134 : 46));
        pixels[p + 1] = min(255, g * f * 0.96 + s * 0.88 + edge * 98);
        pixels[p + 2] = min(255, bl * (f * 0.87 + 0.1) + s * 0.8 + edge * (warm ? 65 : 166));
      }
    }
  }
  function limb(a: Point, b: Point, r: number, col: number, end = r) {
    if (enhanced) {
      portrait.tube(a, b, r, end, col);
      ball(a, r, r, r, col, 0.065);
      ball(b, end, end, end, col, 0.065);
      return;
    }
    const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / max(0.75, r * 0.19)) + 1;
    for (let i = 0; i <= n; i++) {
      const v = i / n,
        radius = r + (end - r) * v;
      ball(
        [a[0] + v * (b[0] - a[0]), a[1] + v * (b[1] - a[1]), a[2] + v * (b[2] - a[2])],
        radius,
        radius,
        radius,
        col,
        0.085,
      );
    }
  }
  function blossom(p: Point, s: number) {
    for (let k = 0; k < 7; k++) {
      const a = (k * 2 * PI) / 7;
      ball([p[0] + cos(a) * s, p[1] + sin(a) * s, p[2]], s * 0.67, s * 0.67, s * 0.48, gold);
    }
    ball([p[0], p[1], p[2] + s * 0.45], s * 0.72, s * 0.72, s * 0.5, 0xb55326);
  }
  function face(
    center: Point,
    actor: FilmPlan['lead'],
    yaw: number,
    tilt: number,
    nod: number,
    t: number,
    pain: number,
    smile: number,
    look: number,
    tear: number,
  ) {
    const tone = skin[actor.skin],
      old = actor.hair === 'silver',
      hair = old ? 0xa18478 : 0x331e29;
    const ca = cos(yaw),
      sa = sin(yaw),
      cr = cos(tilt),
      sr = sin(tilt),
      cn = cos(nod),
      sn = sin(nod);
    function local(x: number, y: number, z: number): Point {
      const a = x * ca + z * sa,
        b = z * ca - x * sa,
        d = y * cn + b * sn;
      return [center[0] + a * cr - d * sr, center[1] + a * sr + d * cr, center[2] + b * cn - y * sn];
    }
    const surface = (x: number, y: number, offset = 0) =>
      local(x, y, 66 * sqrt(max(0.01, 1 - (x / 74) ** 2 - (y / 83) ** 2)) + offset);
    ball(center, 74, 83, 66, tone, 0.12);
    ball(local(0, -39, -20), 81, 62, 68, hair);
    if (actor.hair === 'bun' || old) ball(local(-33, -86, -36), 43, 41, 43, hair);
    for (let k = -1; k <= 1; k += 2) {
      ball(local(k * 70, 3, -1), 12, 16, 13, tone);
      ball(local(k * 71, -28, -7), 12, 38, 26, hair);
      if (actor.hair === 'bun' || old) ball(local(k * 75, 18, 7), 4.8, 5.6, 5, gold, 0.8);
      for (let l = 0; l <= 18; l++) {
        const v = l / 18;
        ball(local(k * (v * 59 - 2), -71 + v * v * 21 + k * 4, 34 - v * v * 10), 18, 18, 17, hair, 0.08);
      }
    }
    if (actor.hair === 'curls')
      for (let k = -3; k <= 3; k++) ball(local(k * 19, -71 + k * k * 2, 35), 19, 24, 21, hair);
    if (actor.hair === 'bun') blossom(local(-47, -54, 51), 6);
    ball(surface(0, 16, 1), 8, 7, 9, tone, 0.19);
    const blink = 1 - ease((0.134 - Math.abs(((t + 1.3) % 3.72) - 1.89)) / 0.095);
    const open = max(0.01, blink * (1 - 0.32 * pain) * (1 - 0.97 * sin(PI * ease((tear - 0.45) * 3))));
    for (const k of [-1, 1]) {
      const x = k * 29;
      if (open > 0.1) {
        ball(surface(x, 0, 1), 16, 17 * open, 8, 0xfff2de);
        const ix = x + look * 4,
          iy = 2 * pain * open;
        ball(surface(ix, iy, 7), 12, 14 * open, 6, 0x5a2c27, 0.52);
        ball(surface(ix, iy - 0.5, 10), 9.8, 11.5 * open, 5, 0x201523, 0.66);
        ball(surface(ix - 3, iy - 5 * open, 15), 3.3, 3.5 * open, 1.8, 0xffffff, 1);
        ball(surface(ix + 4, iy + 3 * open, 15), 1.4, 1.4 * open, 1.4, cream);
      }
      for (let j = 0; j <= 24; j++) {
        const u = j / 12 - 1;
        ball(surface(x + u * 16, (3 - 20 * open) * sqrt(1 - u * u), 5 + 9 * (1 - u * u)), 1.6, 1.85, 2, ink);
        const browY = -25 - 4 * (1 - u * u) + pain * (9 * k * u - 2) - smile * 3;
        ball(surface(x + u * 14, browY, 3), 2.4, 2.8, 2.6, ink);
      }
      if (old)
        for (let j = 0; j < 80; j++) {
          const a = (j * PI) / 40;
          ball(local(x + 21 * cos(a), 21 * sin(a), 80), 1.4, 1.4, 1.4, 0x634133, 0.6);
        }
      if (tear > 0) {
        const v = ease((tear - (k === 1 ? 0.35 : 0.08)) * 1.65);
        if (v > 0) {
          const y = 15 + 51 * v,
            x1 = x * (1 - 0.22 * v);
          ball(surface(x1, y, 6), 3.7, 5.3, 4, 0x8fc9d6, 0.9);
          ball(surface(x1 - 1, y - 2, 8), 1, 1.5, 1, 0xffffff);
        }
      }
    }
    if (old) limb(local(-8, 0, 80), local(8, 0, 80), 1.4, ink);
    for (let j = -19; j <= 19; j++) {
      const u = j / 19;
      ball(surface(j, 37 - smile * 10 * u * u + 0.9 * pain * sin(12 * t + u), 2), 2, 2.1, 2, 0x712533);
    }
  }
  function object(p: Point) {
    const [x, y, z] = p;
    if (shot.prop === 'flower') {
      limb([x, y + 35, z], [x, y - 29, z], 3, 0x347657);
      ball([x - 10, y, z], 13, 6, 4, 0x41975e);
      blossom([x, y - 28, z + 6], 15);
    } else if (shot.prop === 'cup') {
      if (enhanced)
        portrait.mesh(
          48,
          12,
          (u, v) => {
            const angle = u * 2 * PI,
              d = 3.8 * cos(v * 2 * PI);
            return [x + 26 + (13 + d) * cos(angle), y + (12 + d) * sin(angle), z + 3.8 * sin(v * 2 * PI)];
          },
          cream,
        );
      else
        for (let i = 0; i < 32; i++)
          ball([x + 26 + cos((i * PI) / 16) * 13, y + sin((i * PI) / 16) * 12, z], 4, 4, 4, cream);
      if (enhanced) {
        portrait.mesh(
          52,
          18,
          (u, v) => [x + (23 + 4 * v) * cos(2 * PI * u), y + 20 - 41 * v, z + (23 + 4 * v) * sin(2 * PI * u)],
          cream,
        );
        ball([x, y - 20, z], 27, 5, 26, cream);
      } else for (let i = -18; i <= 18; i++) ball([x, y + i, z], 27 + i * 0.14, 6, 26, cream);
      ball([x, y - 21, z + 3], 23, 4, 22, 0x592922);
      blossom([x, y, z + 27], 6);
    } else {
      const book = shot.prop === 'book',
        gift = shot.prop === 'box',
        a = book ? 29 : 47,
        b = book ? 39 : 29;
      const cover = book ? 0x274868 : cream;
      if (enhanced) {
        const power = (v: number) => Math.sign(v) * Math.abs(v) ** 0.16;
        portrait.mesh(
          48,
          16,
          (u, v) => {
            const rise = (v - 0.5) * 3.14;
            return [
              x + a * power(cos(2 * PI * u) * cos(rise)),
              y + b * power(sin(rise)),
              z + (gift ? 25 : 8) * power(sin(2 * PI * u) * cos(rise)),
            ];
          },
          cover,
          0.04,
        );
      } else for (let j = -b; j <= b; j++) ball([x, y + j, z], a, 4, gift ? 25 : 8, cover, 0.06);
      if (gift || book) {
        const d = gift ? 27 : 10;
        limb([x, y - b, z + d], [x, y + b, z + d], 5, red);
        limb([x - a + 3, y, z + d], [x + a - 3, y, z + d], 3.4, gold);
        blossom([x, y, z + d + 6], 7);
      } else {
        for (const k of [-1, 1]) limb([x + k * 43, y - 20, z + 9], [x, y + 6, z + 10], 1.1, 0xc69775);
        ball([x, y + 6, z + 12], 8, 8, 3, red);
      }
    }
  }
  function animateArm(
    pose: Performance,
    side: number,
    other: boolean,
    obj: Point,
    t: number,
    cloth: number,
    tone: number,
  ) {
    const { wave, breath, palm, handToChest } = pose;
    const waving = side < 0 && !other && shot.action === 'wave';
    const shoulder = pose.body(side * 62, 42, -7);
    const span = shot.prop === 'flower' ? 11 : shot.prop === 'cup' ? 27 : shot.prop === 'book' ? 31 : 46;
    const contact = shot.prop === 'cup' ? 10 : shot.prop === 'box' ? 14 : 4;
    const hand: Point = other
      ? side === 1
        ? pose.body(40 - 32 * handToChest, 139 - 72 * handToChest, 73 - 10 * handToChest)
        : pose.body(-26 - 11 * palm, 137 - 41 * palm + breath, 76 + 23 * palm)
      : waving
        ? pose.body(
            -94 - 7 * wave + wave * 15 * sin(t * 6.43),
            125 - 189 * wave + 6 * wave * cos(t * 6),
            84 + 9 * wave,
          )
        : [obj[0] + side * span, obj[1] + 9 + side * 2, obj[2] + contact];
    const elbow = bendArm(shoulder, hand, side, waving ? wave : 0);
    const along = (f: number): Point => shoulder.map((v, i) => v + (elbow[i] - v) * f) as Point;
    limb(shoulder, along(0.69), 22, cloth, 18);
    portrait.tube(along(0.61), along(0.71), 19.4, 19, cream);
    limb(along(0.73), elbow, 15, tone, 14);
    limb(elbow, hand, 14, tone, 10);
    if (other || waving) {
      const rotate = waving
        ? 0.18 + 0.37 * wave * sin(t * 6.43 - 0.6)
        : side === 1
          ? -0.51 - 0.36 * handToChest
          : 0.44 - 0.31 * palm;
      const tip = waving ? 0.88 * (1 - wave) : side === 1 ? 0.91 - 0.95 * handToChest : 1.08 + 0.42 * palm;
      const at = (x: number, y: number, z: number): Point => {
        const r = y * cos(tip) + z * sin(tip);
        return [
          hand[0] + x * cos(rotate) - r * sin(rotate),
          hand[1] + x * sin(rotate) + r * cos(rotate),
          hand[2] + z * cos(tip) - y * sin(tip),
        ];
      };
      portrait.oval(at, 0, -6, 0, 14, 17, 8, tone, 0.11, 0, 20);
      const spread = waving ? wave : side === 1 ? handToChest : palm;
      for (let j = 0; j < 4; j++) {
        const x = (j - 1.5) * 6.2,
          y = -28 + 2.4 * Math.abs(j - 1.36);
        const curl = (1 - spread) * 6 + 0.7 * sin(t * 3.1 + j * 0.41);
        const joint = at(x * (1 + 0.16 * spread), y, 1 + curl * 0.4);
        limb(at(x, -14, 0), joint, 3.44, tone, 3.15);
        limb(joint, at(x * (1 + 0.37 * spread), y - 8.6 + curl, 2 + curl), 3.14, tone, 2.69);
      }
      limb(at(-side * 8, -3, 4), at(-side * (17 + 5 * spread), -13, 7), 5.2, tone, 3.8);
    } else {
      // Move fingers around the same contact as the wrist, without allowing
      // them to slide as the object travels.
      ball(hand, 13, 15, 12, tone);
      const [x, y, z] = hand;
      for (let j = 0; j < 4; j++) {
        const h = y - 9 + j * 5.6,
          len = 14 - 1.8 * Math.abs(j - 1.42);
        const mid: Point = [x - side * 3, h - 2, z + 11];
        limb([x + side * 7, h + 1, z + 6], mid, 3.67, tone, 3.29);
        limb(mid, [x - side * len, h - 2.8, z + 13], 3.29, tone, 2.89);
      }
      limb([x + side * 5, y - 4, z - 4], [x - side * 2, y - 18, z - 6], 5, tone, 3.8);
    }
  }
  return (frame: number) => {
    const t = frame / fps,
      v = ease((t - 0.55) / 3.5),
      beat = sin(v * PI);
    const { mood, action, actor, camera } = shot,
      pair = actor === 'both';
    const sad = mood === 'grief',
      worry = mood === 'worry',
      joy = mood === 'joy';
    const pulse = 0.65 * sin(t * 2.25 + index) + 0.29 * sin(t * 4.2);
    const offer = action === 'offer' ? v : 0,
      lift = action === 'lift' ? v : action === 'embrace' ? 1 : 0;
    const lead = enhanced ? acting(shot, index, t, false) : null;
    const obj: Point = lead?.prop ?? [
      180 + (pair ? -86 : 0) + offer * (pair ? 86 : 22),
      394 - lift * 55 - offer * 31 + pulse * 2,
      90 + offer * 47,
    ];
    const reverse = !!reaction && frame >= 131 && frame < 248;
    const detail = camera === 'detail',
      close = camera === 'portrait';
    zoom =
      (width / 360) *
      (detail ? 2.46 : close && !pair ? 1.75 : camera === 'wide' ? 0.78 : pair ? 0.88 : 1.04) *
      (1 + 0.072 * (index % 2 ? v : 1 - v));
    cx = (detail ? obj[0] : 180) + (index % 2 ? -1 : 1) * (v - 0.5) * 18;
    cy = detail ? obj[1] - 32 : close ? 240 : camera === 'wide' ? 285 : 296;
    if (enhanced) {
      const push = ease(t / 6);
      zoom *= (detail ? 0.9 : pair ? 1.02 : close ? 0.965 : 1.19) * (0.97 + 0.058 * push);
      cx += 4 * sin(0.89 * t + index) + (close ? 10 : 0);
      cy += 4 * cos(0.97 * t + index) + (close ? -18 : detail ? 16 : -6);
      if (action === 'wave' && !detail && !pair && !close) {
        zoom *= 0.89;
        cx -= 11;
      }
      if (pair && !detail) {
        cx = 180 + 3.1 * sin(0.92 * t);
        cy = camera === 'wide' ? 282 : 265;
        zoom = (width / 360) * (camera === 'wide' ? 0.79 : 0.915) * (0.97 + 0.048 * push);
        // Cut on the moving prop, then return to the shared reaction.
        if (reverse) {
          cx = 275 + 5 * ease((t - 2.18) / 1.95);
          cy = 230;
          zoom = (width / 360) * (1.65 + 0.098 * ease((t - 2.18) / 1.95));
        }
      } else if (close) {
        cx = 180 + (actor === 'partner' ? -1 : 1) * (7 + 8 * push);
        cy = 220 + 4 * cos(t * 0.91);
        zoom = (width / 360) * (1.49 + 0.148 * push);
      }
    }
    (reaction && reverse ? reaction : backdrop).copy(pixels);
    depth.fill(-1000);
    if (rain)
      for (let i = 0; i < 140; i++) {
        const y = ((i * 119 + t * (470 + (i % 5) * 65)) % height) | 0,
          x = ((i * 371 + width - y * 0.14) % width) | 0;
        for (let j = 0; j < 19 && y + j < height; j++) {
          const p = ((y + j) * width + x - (j >> 3)) * 3;
          for (let k = 0; k < 3; k++) pixels[p + k] = min(255, pixels[p + k] + (k + 1) * 4);
        }
      }
    function perform(other: boolean) {
      const identity = other || actor === 'partner' ? plan.partner : plan.lead;
      const pose = lead && (other ? acting(shot, index, t, true) : lead);
      const x = pose ? pose.body(0, 190, 0)[0] : 180 + (pair ? (other ? 86 : -86) : 0),
        k = other ? -1 : 1;
      const s = skin[identity.skin],
        cloth = fabric[identity.outfit];
      for (const side of [-1, 1]) limb([x + side * 33, 470, -18], [x + side * 39, 738, -22], 29, ink, 22);
      if (pose) {
        portrait.costume(pose, cloth, s, other ? red : 0x183449, cafe);
        blossom(pose.body(-16, 99, 50), 5);
        portrait.face(identity, s, pose, cafe);
        const sleeve =
          cafe && identity.outfit === 'blue'
            ? 0xffbe22
            : cafe && identity.outfit === 'teal'
              ? 0xffebcb
              : cloth;
        for (const side of [-1, 1]) animateArm(pose, side, other, obj, t, sleeve, s);
        return;
      }
      const react = ease((t - (other ? 1.62 : 0.48)) / 2.55);
      const wait = worry || sad ? 1 : 1 - react;
      const look =
        k * (pair ? 0.86 : action === 'notice' ? 2 * v - 1 : 0.22 * sin(t + index)) + 0.1 * sin(4 * t);
      const lean = action === 'bow' ? v : action === 'rise' ? 1 - v : sad ? 0.58 * react : 0.18 * beat;
      const y = 207 + lean * 21 + 2 * pulse + (other ? 8 : 0);
      ball([x, 409 + pulse * 2, -10], 88, 135, 56, cloth);
      limb([x, 260, 0], [x, 320, 0], 25, s);
      ball([x, 305, 17], 48, 15, 34, other ? red : 0x183449);
      blossom([x - 38, 325, 40], 5);
      face(
        [x + look * 8, y, lean * 10],
        identity,
        look * 0.37,
        0.045 * sin(t * 1.3 + index) + k * lean * 0.09,
        lean * 0.35 + 0.06 * cos(t * 1.65),
        t + index * 0.82 + (other ? 0.76 : 0),
        wait * (sad ? 0.98 : 0.61),
        -0.51 * wait + (joy ? 1 : mood === 'hope' ? 0.7 : 0.25) * react,
        look,
        sad ? react : 0,
      );
      for (const side of [-1, 1]) {
        const wave = action === 'wave' && side === -1 && !other;
        const hand: Point = other
          ? [x + side * (53 - 30 * react), 409 - react * 62 + side * 9, 68]
          : wave
            ? [x - 110 + 22 * sin(t * 6) * beat, 408 - v * 178, 83]
            : [
                obj[0] + side * (shot.prop === 'flower' ? 12 : shot.prop === 'cup' ? 28 : 38),
                obj[1] + 20,
                obj[2] + 14,
              ];
        const shoulder: Point = [x + side * 67, 330 + pulse * 2, -8];
        const elbow: Point = [
          x + side * (87 + beat * 8),
          wave ? 401 - v * 77 : 410 + beat * 8,
          20 + beat * 13,
        ];
        limb(shoulder, elbow, 22, cloth, 17);
        limb(elbow, hand, 15, s, 11);
        ball(hand, 15, 17, 15, s);
        for (let d = 0; d < 4; d++) {
          const [a, b, c] = hand;
          if (wave)
            limb([a - 10 + d * 6, b - 6, c], [a - 14 + d * 8, b - 29 + Math.abs(1 - d) * 3, c], 3.6, s);
          else limb([a + side * 6, b - 9 + d * 5, c + 9], [a - side * 10, b - 12 + d * 5, c + 15], 3.2, s);
        }
      }
    }
    if (pair) perform(true);
    perform(false);
    object(obj);
    if (enhanced && (shot.place === 'shop' || shot.place === 'kitchen') && !detail) {
      const counterTop = height / 2 + (440 - cy) * zoom * 1.08;
      for (let j = max(0, Math.floor(counterTop)); j < height; j++) {
        const d = (j - counterTop) / zoom;
        const grain = sin(d * 1.1) + 0.6 * cos(d * 3.2) + 0.5 * sin(0.36 * d);
        const light = d < 2 ? 1.37 : d < 26 ? 1 + 0.032 * grain : d < 31 ? 0.8 : 0.55;
        for (let i = 0; i < width; i++) {
          const p = (j * width + i) * 3;
          const plank = (i / zoom) % 28;
          const edge = d > 32 ? (plank < 1.3 ? 0.43 : plank < 2 ? 1.3 : 1 + 0.09 * sin(i * 0.053)) : 1;
          const l = light * edge * (1 - 0.58 * (i / width - 0.5) ** 2);
          pixels[p] = min(255, 218 * l);
          pixels[p + 1] = 135 * l;
          pixels[p + 2] = 72 * l;
        }
      }
    }
    const fade =
      (index === 0 ? ease(t / 0.48) : 1) * (index === plan.shots.length - 1 ? ease((5.95 - t) / 1.22) : 1);
    const opacity = ease((t - 0.15) / 0.42) * ease((5.92 - t) / 0.45);
    for (let p = 0; p < caption.length / 4; p++) {
      const target = pixels.length - (caption.length / 4) * 3 + p * 3;
      const a = (opacity * caption[p * 4 + 3]) / 255;
      if (a > 0)
        for (let k = 0; k < 3; k++)
          pixels[target + k] = pixels[target + k] * (1 - a) + caption[p * 4 + k] * a;
    }
    if (fade < 1) for (let i = 0; i < pixels.length; i++) pixels[i] *= fade;
    return pixels;
  };
}

async function scenery(shot: FilmShot, style: FilmStyle, index: number, width: number, height: number) {
  const warm = style === 'amber',
    park = shot.place === 'park',
    interior = shot.place === 'shop' || shot.place === 'kitchen';
  const rect = (x: number, y: number, w: number, h: number, color: string) =>
    '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#' + color + '"/>';
  const disc = (x: number, y: number, r: number, fill: string) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#' + fill + '"/>';
  const light = ['ffe1a2', 'ffac5a', 'd5eeff'];
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960" viewBox="0 0 360 640"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="' +
    (warm ? '#b34444' : style === 'blue' ? '#145380' : '#061123') +
    '"/><stop offset=".64" stop-color="' +
    (warm ? '#ffd395' : style === 'blue' ? '#ffc7a6' : '#295975') +
    '"/></linearGradient></defs><rect width="360" height="640" fill="url(#sky)"/>';
  if (style !== 'rain') svg += disc(index % 2 ? 58 : 305, 144, 40, 'fff0be');
  for (let i = 0; i < 12; i++) {
    const x = i * 33 - 6,
      h = 116 + ((i * 121 + index * 19) % 204);
    if (park) {
      svg +=
        rect(x, 236 - h / 3, 12, 255, '473041') +
        disc(x, 189 - h / 3, 60 + (i % 4) * 13, i % 2 ? '15434b' : '276058');
    } else {
      svg += rect(x, h, 32, 406, i % 2 ? '192f46' : '254964');
      for (let j = 0; j < 26; j++)
        if ((j * 13 + i * 7) % 5 !== 0)
          svg += rect(
            x + 5 + (j % 2) * 14,
            h + 10 + Math.floor(j / 2) * 18,
            7,
            9,
            (j + i) % 3 ? '487596' : 'ffd291',
          );
    }
  }
  svg += rect(0, 420, 360, 220, park ? '315051' : '291f30');
  if (!park) for (const x of [20, 328]) svg += rect(x, 0, 14, 470, '412635') + rect(x, 0, 3, 460, 'cf8556');
  if (interior) {
    for (let j = 0; j < 2; j++) {
      const y = 164 + j * 100;
      svg += rect(0, y, 360, 12, '73352a') + rect(0, y, 360, 3, 'ffb773');
      for (let i = 0; i < 12; i++) {
        const h = 20 + ((i * 91) % 40);
        svg +=
          rect(5 + i * 31, y - h, 24, h, ['ae4531', 'bb804c', '286263'][i % 3]) +
          rect(5 + i * 31, y - h, 24, 6, 'ffe3a3');
      }
    }
    if (shot.place === 'shop')
      for (let j = 0; j < 12; j++) svg += rect(j * 30, 0, 30, 56, j % 2 ? '9d3436' : 'ffce8c');
    else
      svg +=
        disc(285, 70, 42, 'f5b56f') +
        disc(285, 70, 38, 'ffeac4') +
        rect(284, 49, 3, 22, '251d33') +
        rect(284, 70, 17, 3, '251d33');
  }
  for (let i = 0; i < 13; i++) {
    const h = 20 + ((i * 73 + index * 11) % 82);
    svg += rect(8 + i * 29, 0, 1, h, '262634') + disc(8 + i * 29, h, 6, light[i % 3]);
  }
  for (let i = 0; i < 38; i++)
    svg += disc((i * 119 + index * 5) % 360, 320 + ((i * 79) % 132), 3 + (i % 7), light[i % 3]);
  if (width === 1080) {
    if (shot.place === 'shop' && warm) {
      // Daylight through the shop window, glazed pottery and amber shelf lights.
      svg += rect(0, 0, 360, 640, '16383a') + rect(0, 0, 204, 400, 'ffdda0');
      for (let i = 0; i < 164; i++) {
        const x = (i * 117.43) % 195,
          y = (i * 74.72) % 382;
        svg += disc(x, y, 3 + (i % 17), ['879353', 'b3ab4d', 'ffefb3', 'fff7cc', 'f4bc62', '638041'][i % 6]);
      }
      for (const x of [0, 77, 158, 199])
        svg += rect(x, 0, 8, 405, '552e23') + rect(x + 6, 0, 2, 405, 'd49752');
      for (const y of [36, 152, 287]) svg += rect(0, y, 201, 6, '522e25');
      for (let j = 0; j < 5; j++) {
        const y = 76 + j * 73;
        for (let i = 0; i < 5; i++) {
          const x = 212 + 31 * i,
            h = 28 + ((i * 13 + j * 23) % 21);
          const color = ['f3dfb4', '316965', 'b85421', 'd58b35', 'a33b24'][(i + 3 * j) % 5];
          svg +=
            rect(x, y - h, 23, h, color) +
            rect(x - 1, y - h, 25, 5, 'efa955') +
            disc(x + 11, y - 15, 7, 'ffe9bd') +
            disc(x + 11, y - 15, 3, '653321');
        }
        svg +=
          rect(203, y, 157, 10, '7e4023') +
          rect(203, y, 157, 2, 'ffcb71') +
          rect(203, y + 8, 157, 2, '42201a');
      }
      for (let j = 0; j < 4; j++)
        svg +=
          rect(0, 19 * j, 360, 19, ['542d20', '653021', '532314', '642d1c'][j]) +
          rect(0, 19 * j, 360, 1, '9d6337');
      svg += rect(0, 73, 360, 6, '3b201d') + rect(0, 79, 360, 2, 'ffc173');
      for (const x of [42, 181, 310]) {
        svg +=
          rect(x, 0, 2, 95, '442119') +
          disc(x, 95, 14, '763d22') +
          disc(x, 101, 11, 'ffbc54') +
          disc(x, 102, 9, 'fff6c6');
      }
    }
    if (interior) {
      for (const x of [24, 324]) {
        svg +=
          rect(x, 0, 4, 174, '3a2020') +
          disc(x, 166, 20, '864832') +
          disc(x, 171, 14, 'ffce70') +
          disc(x, 170, 8, 'fff5ca');
        for (let j = 0; j < 26; j++) {
          const u = x + 19 * cos(j * 2.4),
            v = 312 + 25 * sin(j * 0.65) - j * 3;
          svg += disc(u, v, 6 + (j % 7), ['185c46', '286747', '77a046', '57854c'][j % 4]);
        }
        svg += rect(x - 19, 311, 38, 39, 'b65d39') + rect(x - 23, 311, 46, 9, 'ffb665');
      }
    }
    for (let i = 0; i < 26; i++)
      svg += disc((i * 83 + 3) % 360, 65 + i * 12, 2 + (i % 6), i % 2 ? 'ffd797' : 'ffb23c');
  }
  if (interior) svg += rect(0, 468, 360, 172, '6d3531') + rect(0, 469, 360, 11, 'b56738');
  return sharp(Buffer.from(svg + '</svg>'))
    .resize(width, height)
    .removeAlpha()
    .blur(((shot.camera === 'portrait' ? 7 : 3) * width) / 540)
    .raw()
    .toBuffer();
}

async function lettering(text: string, width: number) {
  if (!text) return Buffer.alloc(0);
  const d = width / 540;
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const { data, info } = await sharp({
    text: {
      text: '<span foreground="#ffffff">' + escaped + '</span>',
      font: 'Inter Medium ' + 29 * d,
      fontfile: join(process.cwd(), 'src/lib/server/fonts/inter/Inter-Medium.ttf'),
      width: 444 * d,
      align: 'centre',
      spacing: 5 * d,
      wrap: 'word-char',
      rgba: true,
    },
  })
    .resize({ width: 444 * d, height: 136 * d, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
  const parts = [{ input: data, left: Math.round((width - info.width) / 2), top: 169 * d - info.height }];
  const shade =
    '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="260"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-opacity="0"/><stop offset=".58" stop-opacity=".78"/><stop offset="1" stop-opacity=".89"/></linearGradient></defs><rect width="540" height="260" fill="url(#s)"/></svg>';
  return sharp(Buffer.from(shade))
    .resize(width, 260 * d)
    .ensureAlpha()
    .composite(parts)
    .raw()
    .toBuffer();
}
