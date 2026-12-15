// Local time in seconds. Each frame is a pure sample so seeking or retrying a
// shot cannot change the acting or leave the prop behind a moving hand.
import type { FilmShot } from '../dawnwritten-story';
type Point = [number, number, number];
const { sin, cos, exp, sqrt, max, min } = Math;

function ease(a: number, b: number, t: number) {
  const x = min(1, max(0, (t - a) / (b - a)));
  return x ** 3 * (10 + x * (-15 + 6 * x));
}
const bump = (t: number, center: number, width: number) => exp(-(((t - center) / width) ** 2));

export function acting(shot: FilmShot, index: number, t: number, listener: boolean) {
  const { action, mood, actor } = shot;
  const pair = actor === 'both';
  const side = listener || actor === 'partner' ? -1 : 1;
  const quiet = mood === 'worry' || mood === 'grief';
  const happy = mood === 'joy' || mood === 'hope';
  const strength = quiet ? 0.55 : happy ? 1 : 0.68;
  const tempo = (index % 3) * 0.09 + (quiet ? 0.31 : 0);
  const time = t - tempo;
  const first = listener ? 1.26 : action === 'notice' ? 0.84 : 0.48;
  const reply = listener ? 2.76 : action === 'notice' ? 1.28 : action === 'offer' ? 1.02 : 1.94;
  const answer = listener ? 3.63 : 4.41;
  const beat = (at: number, w: number) => bump(time, at, w);
  const shift = (at: number, span: number) => ease(at, at + span, time);
  const wave = action === 'wave' && !listener ? shift(0.54, 0.85) - shift(3.28, 1.18) : 0;
  const reach =
    action === 'offer' ? shift(0.83, 1.42) - 0.091 * shift(2.31, 0.57) + 0.054 * beat(4.21, 0.52) : 0;
  const lift =
    action === 'lift'
      ? shift(0.75, 1.34) - 0.26 * shift(3.68, 1.4)
      : action === 'embrace'
        ? shift(0.54, 1.18)
        : 0;
  const breath = 1.91 * sin(t * 2.47 + index + side * 1.7) + 0.55 * sin(t * 4.16 + side);
  const cradle = action === 'notice' ? 0.65 + 0.35 * shift(2.01, 0.88) - 0.21 * shift(4.47, 1.27) : 0;
  const prop: Point = [
    (pair ? 82 : 180) +
      (pair ? 83 : side * 25) * reach +
      (pair ? -4 : -side * 9) * beat(0.75, 0.34) +
      3 * sin(t * 1.64) +
      23 * wave +
      side * cradle * (21 - 26 * shift(0.74, 1.05) + 14 * shift(3.17, 1.34)),
    394 -
      66 * cradle -
      56 * lift -
      35 * reach -
      16 * beat(1.68, 0.55) +
      5 * beat(0.65, 0.27) -
      6 * beat(4.28, 0.42) +
      breath,
    92 + 17 * reach + 12 * beat(1.75, 0.48) - 19 * lift - 13 * cradle,
  ];
  // Look at the object, then check the other person's reaction. Eyes arrive
  // first. The head brakes more slowly and the chest catches up last.
  function downward(lag: number, span: number) {
    const glance = (at: number) => shift(at + lag, span);
    if (!listener) {
      if (action === 'bow') return glance(0.74) - 0.32 * glance(4.06);
      if (action === 'rise') return 1 - glance(0.79) + 0.29 * beat(3.1 + lag, 0.43);
      if (action === 'notice')
        return 1 - glance(first) + 0.91 * beat(2.86 + lag, 0.34 + span * 0.29) + 0.71 * glance(5.38);
      if (action === 'wave') return 0.51 * beat(3.98 + lag, 0.5);
      if (action === 'embrace') return 0.87 * glance(0.49) - 0.64 * glance(3.78);
      return (
        0.86 * (1 - glance(first)) + 0.78 * (glance(1.39) - glance(2.21)) + 0.54 * beat(4.99 + lag, 0.36)
      );
    }
    return 0.91 * (glance(first) - glance(reply - 0.27)) + 0.66 * beat(4.81 + lag, 0.38);
  }
  const eyes = downward(0, 0.148),
    head = downward(0.076, 0.477),
    chest = downward(0.218, 0.66);
  const surprise = strength * (beat(reply, 0.285) + 0.42 * beat(first + 0.14, 0.28));
  const nod =
    strength *
    (0.94 * beat(answer, 0.201) - 0.44 * beat(answer - 0.24, 0.215) + 0.42 * beat(answer + 0.38, 0.19));
  const laugh = happy ? beat(answer + 0.2, 0.52) * (0.64 + 0.36 * cos((time - answer) * 16)) : 0;
  const soften = shift(reply + 0.17, 0.86);
  const grin =
    mood === 'joy' ? 0.85 : mood === 'hope' ? 0.63 : mood === 'calm' ? 0.24 : mood === 'worry' ? -0.28 : -0.5;
  const smile =
    grin * (0.18 + 0.82 * soften) +
    0.14 * beat(first + 0.43, 0.42) -
    0.17 * surprise +
    0.21 * laugh -
    0.12 * beat(5.19, 0.35);
  const jaw =
    0.04 + 0.63 * surprise + 0.39 * laugh + (happy ? 0.24 * beat(reply + 0.84, 0.46) : 0.12 * beat(2.8, 0.8));
  const blinkAt = (at: number) => shift(at - 0.075, 0.075) * (1 - shift(at + 0.013, 0.123));
  const blink = max(blinkAt(first + 0.097), blinkAt(answer - 0.16), blinkAt(listener ? 5.23 : 2.96));
  const turn = (depth: number) =>
    (pair ? 0.58 : action === 'notice' ? 0.39 : 0.28) - depth * (pair ? (listener ? 0.23 : 0.36) : 0.53);
  const yaw =
    side *
      (turn(head) +
        0.1 * beat(first + 0.64, 0.42) -
        0.11 * beat(reply, 0.34) +
        0.083 * beat(answer + 0.36, 0.49)) +
    0.019 * sin(2.3 * t);
  const pitch =
    -0.048 +
    0.32 * head +
    0.17 * nod -
    0.156 * surprise * (1 - head) +
    0.058 * beat(3.16, 0.26) +
    0.026 * sin(2.17 * t + side);
  const roll =
    side *
      (0.124 * beat(first + 0.65, 0.49) -
        0.165 * beat(reply + 0.26, 0.47) +
        0.145 * beat(answer + 0.18, 0.53) -
        0.07 * beat(5.35, 0.41)) +
    0.029 * sin(2.34 * t + index);
  const gaze =
    side *
    ((pair ? 0.94 : 0.78) -
      (pair ? (listener ? 0.22 : 0.68) : 1.09) * eyes -
      0.22 * beat(reply, 0.17) +
      0.12 * beat(answer, 0.15));
  const focus = 4.7 * eyes - 0.9 * surprise + 0.37 * sin(3.2 * t);
  const brow = 5.11 * surprise + 2.57 * beat(first + 0.64, 0.32) - 2.31 * nod - 1.48 * blink;
  const arch =
    side * (2.55 * beat(reply + 0.35, 0.49) - 2.48 * beat(3.22, 0.4) + 1.68 * beat(answer + 0.36, 0.5));
  const squint = 0.27 * laugh + 0.13 * beat(answer, 0.33) + 0.12 * soften * Number(happy);
  const pain = quiet ? 0.44 + 0.46 * soften : 0.24 * (1 - soften);
  const weight =
    side *
    ((pair ? 4 : 9) * beat(first + 0.58, 0.59) -
      7 * beat(reply + 0.16, 0.412) +
      5 * beat(answer + 0.23, 0.52) +
      (listener ? 3 : 6) * reach -
      4 * chest);
  const rise = breath + 5 * chest + 2 * nod - 4 * beat(reply + 0.15, 0.33) + 2 * laugh;
  const swivel = side * (0.41 * turn(chest) + 0.12 * reach - 0.064 * beat(reply + 0.24, 0.43));
  const slope =
    side *
    (0.053 * beat(first + 0.83, 0.59) -
      0.084 * beat(reply + 0.38, 0.47) +
      0.066 * beat(answer + 0.31, 0.38) +
      0.087 * wave);
  const x = pair ? (listener ? 278 : 82) : 180;
  const center: Point = [
    x + weight + 10 * yaw + side * (3 * nod - 3 * surprise),
    194 + rise + 6 * head + 3.2 * nod - 5 * surprise + (listener ? 3 : 0),
    9 + 13 * head + 6 * nod - 8 * surprise + 7 * reach,
  ];
  // Keep the hips planted while the ribcage rotates. Shoulders and costume
  // use the same coordinates, including their depth when turning sideways.
  const body = (a: number, b: number, c: number): Point => {
    const upper = 1 - ease(12, 190, b);
    const angle = swivel * upper,
      radius = a * cos(angle) + c * sin(angle);
    return [
      x + weight * upper + radius,
      288 + b + upper * (rise + slope * radius),
      c * cos(angle) - a * sin(angle) + upper * (7 * reach - 4 * surprise),
    ];
  };
  const palm = shift(1.42, 0.91) - shift(3.41, 1.21);
  const handToChest = shift(2.45, 0.86) - 0.67 * shift(4.34, 1.12);
  return {
    body,
    swivel,
    slope,
    center,
    prop,
    blink,
    squint,
    brow,
    arch,
    smile,
    jaw,
    surprise,
    pain,
    focus,
    gaze,
    pitch,
    yaw,
    roll,
    wave,
    palm,
    handToChest,
    reach,
    breath,
    tear: mood === 'grief' ? shift(1, 3.6) : 0,
  };
}
export type Performance = ReturnType<typeof acting>;

// Two-bone IK. The elbow bends away from the torso. The pole vector stays
// continuous when the wrist swings above shoulder height.
export function bendArm(shoulder: Point, wrist: Point, side: number, wave: number): Point {
  const [x, y, z] = wrist.map((v, i) => v - shoulder[i]);
  const d = Math.hypot(x, y, z) || 1;
  const pole = [side * (0.59 + 0.82 * wave), 1, -0.42];
  const projection = (pole[0] * x + pole[1] * y + pole[2] * z) / (d * d);
  const bend = pole.map((v, i) => v - projection * [x, y, z][i]);
  const upper = 92,
    lower = 107;
  const along = max(0.08, min(0.5, (d * d + upper ** 2 - lower ** 2) / (2 * d * d)));
  const height = sqrt(max(0, upper ** 2 - (along * d) ** 2)) / (Math.hypot(...bend) || 1);
  return shoulder.map((v, i) => v + [x, y, z][i] * along + bend[i] * height) as Point;
}

export function poseArm(
  shot: FilmShot,
  pose: Performance,
  side: number,
  other: boolean,
  obj: Point,
  t: number,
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

  return { side, shoulder, elbow, hand, waving, grip: !other && !waving };
}
