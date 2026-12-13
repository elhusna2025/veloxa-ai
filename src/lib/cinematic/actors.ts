import type { Cut, Film, Look } from './director';
import {
  type Ctx,
  type Point,
  grad,
  halo,
  oval,
  path,
  rect,
  sin,
  cos,
  PI,
  ivory,
  gold,
  mint,
  ink,
  coral,
  ease,
  withView,
} from './paint';
import { packageBox } from './space';

const skin = {
  honey: ['#ffdfa7', '#df8b5e', '#7b3c3a'],
  umber: ['#edac77', '#995337', '#45202a'],
  peach: ['#ffedc1', '#f2a87c', '#ac513e'],
};
const coats = {
  rust: ['#ffaf53', '#c45125', '#572431'],
  teal: ['#81e0cb', '#11767d', '#112739'],
  navy: ['#829eca', '#30477c', '#151c39'],
  plum: ['#ff9a83', '#9a3654', '#341731'],
};
const brown = ['#854032', '#381f2a', '#171323'],
  grey = ['#fff0cf', '#a7acb8', '#424252'],
  ceramic = ['#fff9df', '#fdce82', '#974435'];
function clay(c: Ctx, x: number, y: number, rx: number, ry: number, col: string[], direction = 1) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(-0.47 * direction, -0.54, 0.02, 0, 0, 1.04);
  g.addColorStop(0, col[0]);
  g.addColorStop(0.62, col[1]);
  g.addColorStop(0.94, col[2]);
  g.addColorStop(1, col[1]);
  oval(c, 0, 0, 1, 1, g);
  c.restore();
}
function curve(c: Ctx, a: Point, b: Point, d: Point, col: string, width: number) {
  c.beginPath();
  c.moveTo(...a);
  c.quadraticCurveTo(...b, ...d);
  c.strokeStyle = col;
  c.lineWidth = width;
  c.stroke();
}
export function prop(c: Ctx, kind: Cut['prop'], u: number) {
  if (kind === 'box') {
    withView(c, 0, 0, 0.36, () => packageBox(c, u));
    return;
  }
  if (kind === 'letter') {
    rect(c, -56, -33, 112, 70, grad(c, -33, 37, ivory, '#e7ae77'), 5);
    path(
      c,
      [
        [-54, -30],
        [0, 9],
        [54, -30],
      ],
      '#c07b4e',
      2,
    );
    clay(c, 0, 6, 10, 10, coats.rust);
    return;
  }
  if (kind === 'flower') {
    curve(c, [2, 48], [-6, 4], [0, -26], '#36947c', 6);
    oval(c, 14, 13, 19, 7, mint, -0.7);
    for (let j = 0; j < 10; j++) clay(c, 20 * sin(j * 0.628), -23 + 20 * cos(j * 0.628), 13, 14, ceramic);
    clay(c, 0, -23, 16, 16, coats.rust);
    return;
  }
  // A lathed porcelain cup. The handle, decal and reflection rotate around the cylinder.
  const yaw = -0.72 + 1.44 * ease(u),
    rot = cos(yaw);
  c.save();
  c.scale(rot, 1);
  oval(c, 44, 0, 22, 23, '#ad6848');
  c.lineWidth = 7;
  c.strokeStyle = ivory;
  c.stroke();
  oval(c, 44, 0, 14, 15, '#49322d');
  c.restore();
  const g = c.createLinearGradient(-46, 0, 46, 0);
  ['#c97c4c', '#fff6d7', '#ffe6b2', '#daa165', '#8a4738', '#eea957'].forEach((a, i) =>
    g.addColorStop([0, 0.14, 0.43, 0.74, 0.96, 1][i], a),
  );
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-46, -30);
  c.bezierCurveTo(-44, 30, -28, 35, 0, 35);
  c.bezierCurveTo(28, 35, 44, 30, 46, -30);
  c.fill();
  oval(c, 0, -30, 46, 11, ivory);
  oval(c, 0, -29, 42, 8, '#783a28');
  oval(c, 1, -28, 39, 6, '#341820');
  c.save();
  c.translate(sin(yaw) * 32, 1);
  c.scale(rot, 1);
  oval(c, 0, 0, 8, 13, '#813629', 0.5);
  curve(c, [5, -10], [-6, -3], [-4, 10], gold, 1.8);
  c.restore();
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 26; i++) {
      const t = (i / 26 + u * 2.4 + k * 0.2) % 1;
      oval(
        c,
        -18 + k * 15 + sin(t * 7 + u * 9 + k) * t * 12,
        -34 - t * 69,
        1 + 5 * t,
        3 + 4 * t,
        'rgba(255,245,225,' + 0.076 * sin(t * PI) + ')',
      );
    }
}
// The head moves as a single local coordinate system. Project features onto the
// surface of a rotating ellipsoid so the far eye and hairline recede on a turn.
function head(
  c: Ctx,
  person: Look,
  yaw: number,
  pitch: number,
  t: number,
  ache: number,
  joy: number,
  tear: number,
  other: boolean,
) {
  const s = skin[person.skin],
    hair = person.hair === 'silver' ? grey : brown;
  const ca = cos(yaw),
    sa = sin(yaw);
  function at(
    x: number,
    y: number,
    z = 86 * Math.sqrt(Math.max(0.01, 1 - (x / 91) ** 2 - (y / 104) ** 2)),
  ): Point {
    const depth = z * ca - x * sa;
    return [((x * ca + z * sa) * 640) / (660 - depth * 0.35), y * cos(pitch) + depth * sin(pitch)];
  }
  const blink = Math.pow(Math.max(0, cos(t * 2.08 + (other ? 0.1 : 2.1))), 90);
  if (person.hair === 'bun') clay(c, -32 - 22 * sa, -99, 48, 45, hair);
  clay(c, 0, -20, 96, 98, hair);
  for (const k of [-1, 1]) {
    clay(c, k * 86, 8, 16, 23, s);
    oval(c, k * 91, 10, 6, 12, s[2]);
    clay(c, k * 91, 28, 5, 5, ceramic);
  }
  clay(c, 0, 3, 89, 99, s);
  c.save();
  c.beginPath();
  c.ellipse(0, 3, 89, 99, 0, 0, PI * 2);
  c.clip();
  for (const k of [-1, 1]) {
    const [x, y] = at(32 * k, -1),
      d = Math.max(0.6, ca - k * sa * 0.34),
      open = (1 - blink * 0.99) * (1 - 0.17 * ache - 0.18 * joy);
    const [bx, by] = at(33 * k, -26);
    curve(c, [bx - k * 17, by - ache * 9], [bx, by - 9], [bx + k * 19 * d, by + 4 * ache], brown[1], 6);
    const [xx, yy] = at(43 * k, 29);
    halo(c, xx, yy, 23, '#d535344f');
    for (let i = 0; i < 3; i++) oval(c, xx + k * (i - 1) * 6, yy + 3 * (i % 2), 1.5, 1.3, '#83342970');
    if (open > 0.09) {
      oval(c, x, y, 18 * d, 20 * open, '#fff2d8');
      const a = x + (sa * 7 + 1.6 * sin(t * 3)) * d,
        b = y + (ache * 4 + 1.1 * cos(t * 1.68)) * open;
      oval(c, a, b, 13 * d, 17 * open, grad(c, b - 13, b + 13, '#171021', '#71392a'));
      oval(c, a, b - 1, 9 * d, 12 * open, '#160e19');
      oval(c, a - 4 * d, b - 6 * open, 4 * d, 4.2 * open, 'white');
      oval(c, a + 5 * d, b + 5 * open, 1.6 * d, 1.7 * open, ivory);
    }
    curve(c, [x - 18 * d, y], [x, y - 38 * open], [x + 18 * d, y], brown[1], 3);
    if (tear > 0 && k === -1) {
      const v = ease(tear);
      curve(c, [x, y + 17], [x - 6, y + 22], [x - 4, y + 16 + v * 42], '#bce7f8aa', 3);
      oval(c, x - 4, y + 17 + v * 42, 4.6, 7, '#c5edffc9');
      oval(c, x - 5, y + 14 + v * 42, 1.9, 3, 'white');
    }
  }
  clay(c, ...at(0, 21, 92), 10, 8, s);
  const [x, y] = at(0, 50);
  curve(
    c,
    [x - 16, y - joy * 4 + 4 * ache],
    [x, y + joy * 24 - 10 * ache + sin(t * 5) * ache * 1.4],
    [x + 16, y - joy * 5 + ache * 5],
    '#672935',
    4.5,
  );
  c.restore();
  const curly = person.hair === 'curls';
  for (let i = -6; i <= 6; i++) {
    const phi = i * 0.214 + yaw * 0.22,
      x = 79 * sin(phi),
      y = -88 * cos(phi) - 16 + sin(i * 0.8) * 5;
    clay(c, x, y, curly ? 29 : 20, curly ? 31 : 21, hair);
  }
  if (!curly) {
    c.save();
    c.translate(-17 + sa * 33, -77);
    c.rotate(-0.31);
    clay(c, 0, 0, 64, 26, hair);
    curve(c, [-53, 2], [-18, -17], [42, -5], '#ffe8b839', 2);
    c.restore();
  }
  if (person.hair === 'silver') {
    for (const k of [-1, 1]) {
      const [a, b] = at(32 * k, 0);
      c.beginPath();
      c.ellipse(a, b, 24 * ca, 24, 0, 0, 2 * PI);
      c.strokeStyle = gold;
      c.lineWidth = 2.7;
      c.stroke();
    }
    path(c, [at(-9, -3), at(9, -3)], gold, 2);
  }
}
function arm(c: Ctx, start: Point, end: Point, side: number, s: string[], cloth: string[]) {
  const dx = end[0] - start[0],
    dy = end[1] - start[1],
    len = Math.max(1, Math.hypot(dx, dy));
  const bend = Math.sqrt(Math.max(0, 83 ** 2 - (len / 2) ** 2));
  // Lower the elbow into the near plane on a cross-body reach.
  const elbow: Point = [
    start[0] + dx * 0.5 + ((side * dy) / len) * bend * 0.54,
    start[1] + dy * 0.5 + (Math.abs(dx) / len) * bend * 0.86,
  ];
  path(c, [start, elbow], cloth[2], 49);
  path(c, [start, elbow], cloth[1], 43);
  path(
    c,
    [
      [start[0] - 11, start[1]],
      [elbow[0] - 11, elbow[1]],
    ],
    cloth[0] + '6c',
    7,
  );
  path(c, [elbow, end], s[2], 34);
  path(c, [elbow, end], s[1], 29);
  clay(c, ...elbow, 22, 20, cloth);
}
function fingers(c: Ctx, p: Point, k: number, s: string[]) {
  clay(c, ...p, 18, 17, s);
  for (let j = 0; j < 3; j++) clay(c, p[0] - k * 8, p[1] - 8 + j * 8, 15 - j, 5, s);
  clay(c, p[0] + k * 6, p[1] - 11, 8, 11, s);
}
export function acting(c: Ctx, film: Film, cut: Cut, u: number) {
  const t = u * cut.seconds,
    contact = cut.action === 'touch',
    give = cut.action === 'give',
    walk = cut.action === 'walk';
  const pair = contact || give || walk,
    reach = ease((u - 0.07) * 2.7),
    react = ease((u - 0.45) * 2.8);
  const close = !pair && cut.action !== 'notice';
  const object: Point = [
    pair ? (give ? -129 + 128 * reach + 112 * react : -152) : 0,
    113 - 26 * reach + 7 * sin(t * 2),
  ];
  const handoff = ease((u - 0.49) * 4);
  const positions = [pair ? -139 : 0, 139 + (contact ? 155 * (1 - reach) : 0)];
  const breath = (i: number) => 3 * sin(t * 2.6 + i) + (walk ? 6 * cos(t * 10 + i) : 0);
  const hands: Point[][] = [[], []];
  function body(i: number) {
    const other = i === 1,
      p = other ? film.other : film.lead,
      k = other ? -1 : 1;
    const x = positions[i],
      y = breath(i);
    const s = skin[p.skin],
      cloth = coats[p.coat];
    const happy = cut.mood === 'bright' || cut.action === 'smile',
      sad = cut.mood === 'sad',
      fear = cut.mood === 'tense';
    const tension = contact && !other ? 1 - react : sad ? ease(u * 2) : fear ? 0.6 : 0;
    const smile = happy ? 0.25 + 0.75 * ease(u * 2 - i * 0.45) : contact ? (other ? 0.33 : 0.46 * react) : 0.06;
    const yaw = pair
      ? (contact && !other ? -0.12 + 0.67 * react : 0.48) * k
      : cut.action === 'notice'
        ? -0.44 + 0.98 * reach
        : 0.07 * sin(t);
    const lean = tension * 0.26 + (give ? 0.12 * sin(u * PI) : 0);
    const headX = x + sin(yaw) * 20,
      headY = y - 91 + lean * 66;
    for (const j of [-1, 1]) {
      const swing = walk ? sin(t * 5 + i) * j : 0;
      const foot: Point = [x + 42 * j + swing * 43, 421 - 22 * Math.max(0, cos(t * 5 + i) * j) * (walk ? 1 : 0)];
      path(c, [[x + j * 38, y + 192], [x + j * 40 + swing * 30, 302], foot], ink, 57);
      clay(c, ...foot, 41, 18, brown);
    }
    clay(c, x, y + 128, 99, 144, cloth);
    path(
      c,
      [
        [x, y - 49],
        [x, y + 49],
      ],
      s[1],
      52,
    );
    curve(c, [x - 59, y + 23], [x, y + 68], [x + 59, y + 23], cloth[2], 20);
    curve(c, [x - 58, y + 18], [x, y + 58], [x + 58, y + 18], cloth[0], 5);
    if (!other && cut.place === 'cafe') {
      rect(c, x - 54, y + 61, 108, 141, '#253949', 12);
      for (const j of [-1, 1]) {
        path(
          c,
          [
            [x + j * 49, y + 15],
            [x + j * 39, y + 70],
          ],
          '#294957',
          11,
        );
        clay(c, x + j * 39, y + 73, 5, 5, ceramic);
      }
    }
    withView(c, headX, headY, 1, () => {
      c.rotate(lean * 0.14 * k + 0.038 * sin(t * 1.6 + i));
      head(
        c,
        p,
        yaw,
        lean + 0.028 * cos(t),
        t + cut.index * 0.3,
        tension,
        smile,
        sad ? Math.max(0, (u - 0.19) * 1.55) : 0,
        other,
      );
    });
    for (const side of [-1, 1]) {
      const shoulder: Point = [x + side * 72, 53 + y];
      let hand: Point = [x + side * 83, 186 + y + sin(t * 5 + i) * side * (walk ? 22 : 3)];
      if (!walk && (!other || give)) {
        const hold = other ? reach : 1 - handoff * (give ? 1 : 0);
        const grasp = give && side === k ? side * (1 - 2 * (other ? 1 - handoff : reach)) : side;
        const targetX = object[0] + grasp * 39;
        // Only the inside hands bridge the two bodies during the exchange.
        const amount = give && side !== k ? (other ? handoff : 1 - reach) : hold;
        hand = [hand[0] + (targetX - hand[0]) * amount, hand[1] + (object[1] + 7 - hand[1]) * amount];
      }
      if (other && contact && side === -1)
        hand = [x - 76 + reach * (-60 - x + 76), y + 160 + (34 + breath(0) - y - 160) * reach];
      hands[i].push(hand);
      arm(c, shoulder, hand, side, s, cloth);
    }
  }
  c.save();
  if (walk) {
    c.translate((u - 0.5) * 90, -73);
    c.scale(0.76 + 0.09 * u, 0.76 + 0.09 * u);
  } else if (close) {
    const k = 1.28 + ease(u) * 0.23;
    c.scale(k, k);
    c.translate(0, 46);
  } else c.scale(0.98, 0.98);
  body(0);
  if (pair) body(1);
  if (!walk) withView(c, ...object, 1, () => prop(c, cut.prop, u));
  hands.forEach((row, i) =>
    row.forEach((hand, j) => fingers(c, hand, j ? 1 : -1, skin[(i ? film.other : film.lead).skin])),
  );
  c.restore();
}
