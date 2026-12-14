import type { DirectedShot, ShotReview } from '../documentary-direction';
import { theatre } from './documentary-theatre';
import { width, height } from './documentary-stage';

const historySize = 48,
  batchSize = 16,
  columns = 24,
  rows = 14;

// Average small areas instead of comparing individual high-frequency texture.
// Ignore titles and subtitles, so new text cannot conceal a recycled image.
export async function sampleShot(shot: DirectedShot) {
  const render = await theatre({ ...shot, emphasis: '' }, true);
  const rgb = render(Math.floor((shot.start + shot.end) / 2));
  const result = Buffer.alloc(columns * rows);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++) {
      const left = Math.floor(((x + 2) * width) / (columns + 4)),
        top = Math.floor(((y + 1) * height) / (rows + 2));
      let sum = 0;
      for (let dy = 0; dy < 40; dy += 5)
        for (let dx = 0; dx < 40; dx += 5) {
          const k = 3 * ((top + dy) * width + left + dx);
          sum += rgb[k] * 0.299 + rgb[k + 1] * 0.587 + rgb[k + 2] * 0.114;
        }
      result[y * columns + x] = Math.round(sum / 64);
    }
  return result;
}

// Discount uniform lighting shifts. Values below one flag a possible repeat.
// Be stricter about the last minute than the more distant shots.
function separation(current: Buffer, prior: Buffer[]) {
  let nearest = Infinity;
  for (const [i, other] of prior.entries()) {
    let offset = 0,
      distance = 0;
    for (let j = 0; j < current.length; j++) offset += current[j] - other[j];
    offset /= current.length;
    for (let j = 0; j < current.length; j++) distance += Math.abs(current[j] - other[j] - offset);
    const age = prior.length - i;
    nearest = Math.min(
      nearest,
      (distance / current.length + 0.12 * Math.abs(offset)) / (age === 1 ? 21 : age <= 7 ? 15 : 9),
    );
  }
  return nearest;
}

export async function reviewShots(
  plan: DirectedShot[][],
  previous: ShotReview,
  history: string[],
  sample = sampleShot,
) {
  const shots = plan.flat();
  if (
    !shots.length ||
    previous.checked > shots.length ||
    (previous.total && previous.total !== shots.length) ||
    history.length !== Math.min(previous.checked, historySize)
  )
    throw Error('Urutan pemeriksaan visual tidak lengkap.');
  const recent = history.map((s) => Buffer.from(s, 'base64'));
  const review = { ...previous, total: shots.length, changes: [...previous.changes], similar: [...previous.similar] };
  const end = Math.min(shots.length, previous.checked + batchSize);
  let lastLens =
    previous.changes.at(-1)?.index === previous.checked - 1
      ? previous.changes.at(-1)?.lens
      : shots[previous.checked - 1]?.lens;
  for (let i = previous.checked; i < end; i++) {
    const shot = shots[i];
    let best = shot,
      frame = await sample(shot),
      score = separation(frame, recent);
    // Vary the composition, keeping the cast, location, action and audio clock intact.
    for (let attempt = 1; score < 1 && attempt <= 2; attempt++) {
      const lenses = [1, 2, 3]
        .map((d) => (shot.lens + d) % 4)
        .filter((lens) => lens !== lastLens && lens !== shots[i + 1]?.lens);
      const alternative = {
        ...shot,
        reframed: true,
        lens: lenses[(attempt - 1) % lenses.length],
        variant: shot.action === 'arrive' ? shot.variant : (shot.variant + attempt) % 3,
      };
      const test = await sample(alternative),
        candidate = separation(test, recent);
      if (candidate > score) {
        best = alternative;
        frame = test;
        score = candidate;
      }
    }
    if (best !== shot) review.changes.push({ index: i, lens: best.lens, variant: best.variant });
    if (score < 1) review.similar.push(i);
    recent.push(frame);
    if (recent.length > historySize) recent.shift();
    lastLens = best.lens;
    review.checked++;
  }
  return { review, history: recent.map((b) => b.toString('base64')) };
}
