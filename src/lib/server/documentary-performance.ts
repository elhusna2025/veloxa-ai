import type { DirectedShot } from '../documentary-direction';
import type { V } from './documentary-camera';

function ease(u: number) {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

// A glance leads the head turn. Reactions settle after the focal gesture.
// Time comes from the entire shot, including when the worker resumes mid-shot.
export function reaction(shot: DirectedShot, t: number, role: number, working: boolean) {
  const seconds = (t * (shot.end - shot.start)) / 25;
  const phase = (((shot.seed % 31) + role * 13) % 31) / 31;
  const stress =
    /\b(lost|loss|gone|arrest\w*|stopped|evicted|closed|banned|prison\w*|hospital|beat\w*|detained|death|grief|lonely|failed|debt|fear|cut down|disappeared|attack\w*)\b/i.test(
      shot.words,
    );
  const joy =
    !stress &&
    /\b(laugh\w*|smil\w*|won|happy|reunited|released|free|glad|award\w*|prize|success\w*|celebrat\w*|alive|grew|thriv\w*)\b/i.test(
      shot.words,
    );
  const accent = ease((t - 0.08 - 0.12 * phase) * 4.4) * (1 - 0.65 * ease((t - 0.69) * 3.5));
  const glance = ease((t - 0.09 - 0.1 * phase) * 18) - ease((t - 0.64 - 0.14 * phase) * 15);
  const delta = (seconds + phase * 2.3) % (3.28 + phase * 0.93);
  const blink = ease((delta - 2.35) / 0.072) * (1 - ease((delta - 2.43) / 0.118));
  return {
    blink,
    brow: (stress ? 0.103 : joy ? 0.046 : working ? -0.045 : 0.052) * accent,
    smile: stress ? -0.072 - 0.052 * accent : joy ? 0.053 * accent : -0.036 + 0.013 * accent,
    gaze: 0.031 * (role % 2 ? -1 : 1) * glance,
    down: (working ? 0.035 : stress ? 0.022 : 0.005) * glance,
    curl: ease((t - 0.06) * 4.8) * (1 - ease((t - 0.76) * 4.6)),
  };
}

// A thumb and four jointed digits, with the fingertips turning inward on a grip.
export function finger(p: V, side: number, digit: number, grip: number, tilt: number) {
  const fraction = (digit - 1.5) / 1.5;
  const length = [0.078, 0.086, 0.079, 0.061][digit];
  const knuckle: V = [p[0] - side * 0.039, p[1] - fraction * 0.032, p[2] + 0.034];
  const extend = (a: V, radius: number, bend: number): V => [
    a[0] - side * radius * Math.cos(bend) * Math.cos(tilt),
    a[1] + radius * (Math.sin(tilt) - fraction * 0.14 * (1 - grip)),
    a[2] - radius * Math.sin(bend),
  ];
  const joint = extend(knuckle, length * 0.55, 0.06 + grip * 0.69);
  const tip = extend(joint, length * 0.45, 0.2 + grip * 1.54);
  return { knuckle, joint, tip };
}
