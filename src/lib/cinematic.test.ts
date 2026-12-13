import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  describe,
  direct,
  duration,
  example,
  filmSchema,
  formats,
  fromText,
  issues,
  styles,
} from './cinematic/director';
import { cafeDefaults, cafeFilm, simulate } from './cinematic/cafe';
import { score, sampleRate } from './cinematic/music';

test('source text survives bilingual scene detection and manual overrides', () => {
  const scenes = fromText(
    'Di halte, sebuah tangan menyentuh bahunya.\nShe handed him a flower.\n32, 14, 1.\n2014 2020\nWalked home.',
  );
  const film = { ...example(), scenes };
  const cuts = direct(film);
  assert.deepEqual(
    cuts.map((c) => c.style),
    ['acting', 'acting', 'graph', 'time', 'acting'],
  );
  assert.equal(cuts[0].action, 'touch');
  assert.equal(cuts[0].place, 'stop');
  assert.equal(cuts[1].action, 'give');
  assert.equal(cuts[1].prop, 'flower');
  assert.equal(cuts[4].action, 'walk');
  assert.match(issues({ ...cuts[0], action: 'smile' })[0], /berbeda/);
  assert.equal(direct({ ...film, style: 'paper' })[1].style, 'paper');
  film.scenes[1].style = 'acting';
  assert.equal(direct({ ...film, style: 'paper' })[1].style, 'acting');
  assert.deepEqual(cuts[2].values, [32, 14, 1]);
  assert.deepEqual(describe('$1,000').values, []);
  assert.equal(
    direct(film)
      .map((s) => s.text)
      .join(' '),
    scenes.map((s) => s.text).join(' '),
  );
});
test('all presets respect target aspect ratios and saved cast', () => {
  const plan = example();
  for (const [format, [, w, h]] of Object.entries(formats)) {
    const film = filmSchema.parse({ ...plan, format });
    assert.equal(duration(film), 60);
    assert.deepEqual(direct(film).flatMap(issues), []);
    assert.equal(direct(film).at(-1)?.start, 54);
    assert.equal(
      w / h,
      format === 'youtube' ? 16 / 9 : format === 'square' ? 1 : format === 'feed' ? 4 / 5 : 9 / 16,
    );
    assert.deepEqual(film.lead, plan.lead);
  }
  for (const style of Object.keys(styles)) assert.ok(filmSchema.safeParse({ ...plan, style }).success);
  assert.equal(filmSchema.safeParse({ ...plan, scenes: [] }).success, false);
});
test('long script partitions whole words, not forced into one minute', () => {
  const source = 'June waited for Rosa at the hospital bus stop. '.repeat(240).trim();
  const scenes = fromText(source);
  assert.equal(scenes.map((s) => s.text).join(' '), source);
  assert.ok(duration({ ...example(), scenes }) > 300);
  assert.ok(filmSchema.safeParse({ ...example(), scenes }).success);
  assert.throws(() => fromText('  '));
  const base = direct(example())[0];
  assert.ok(issues({ ...base, style: 'graph', values: [1] }).length);
  assert.ok(issues({ ...base, style: 'map', detail: '' }).length);
});
test('cafe figures use contribution margin, variable expense, and real losses', () => {
  assert.deepEqual(simulate(cafeDefaults), {
    margin: 15,
    revenue: 1250,
    expense: 1100,
    net: 150,
    threshold: 40,
  });
  assert.equal(simulate({ ...cafeDefaults, fixed: 601 }).threshold, 41);
  assert.equal(simulate({ ...cafeDefaults, cost: 25 }).threshold, null);
  assert.throws(() => simulate({ ...cafeDefaults, cups: -3 }));
  const loss = cafeFilm({ ...cafeDefaults, cups: 30 }, 'feed');
  assert.match(loss.scenes.at(-1)!.text, /Rugi Rp150.000/);
  assert.deepEqual(direct(loss).flatMap(issues), []);
  assert.equal(duration(loss), 35);
});
test('music aligns to the cut, varies with mood, and releases to silence', () => {
  const c = { ...direct(example())[4], start: 0, seconds: 3 };
  const [left, right] = score([c], 0, 3);
  assert.equal(left.length, 3 * sampleRate);
  assert.equal(right.length, left.length);
  assert.ok(left.every((n) => Number.isFinite(n) && Math.abs(n) < 1));
  assert.ok(left.some((n, i) => Math.abs(n - right[i]) > 0.01));
  assert.ok(Math.abs(left[left.length - 1]) < 0.0001);
  assert.notDeepEqual(score([{ ...c, mood: 'sad' }], 0, 3)[0], left);
});
test('partial keywords do not turn a report into a handoff or a train into rain', () => {
  assert.equal(describe('Dia memberitahu ibu.').action, 'alone');
  assert.equal(describe('Dia memberikan surat.').action, 'give');
  assert.equal(describe('The debt returned.').action, 'alone');
  assert.equal(direct({ ...example(), scenes: fromText('A train entered the city.') })[0].style, 'city');
});
test('irregular visual cuts never restart music or lose stereo echoes on seek', () => {
  const base = direct(example())[0];
  const cuts = [
    { ...base, seconds: 7 },
    { ...base, index: 1, start: 7, seconds: 3 },
  ];
  const whole = score([{ ...base, seconds: 10, style: 'type' }], 5, 4);
  const plain = cuts.map((c) => ({ ...c, style: 'type' as const }));
  const before = score(plain, 5, 2);
  const after = score(plain, 7, 2);
  for (const ch of [0, 1]) {
    assert.ok(before[ch].every((v, i) => v === whole[ch][i]));
    assert.ok(after[ch].every((v, i) => v === whole[ch][2 * sampleRate + i]));
  }
});
test('the outgoing chord sustains through scene changes including the quiet shoulder cue', () => {
  const cuts = direct(example());
  for (const at of [6, 18, 24, 30, 54]) {
    const before = score(cuts, at - 0.02, 0.02);
    const after = score(cuts, at, 0.02);
    for (const ch of [0, 1]) {
      for (const samples of [before[ch], after[ch]]) {
        const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
        assert.ok(rms > 0.006, 'unexpected dip at ' + at + 's');
      }
      assert.ok(Math.abs(before[ch].at(-1)! - after[ch][0]) < 0.03);
    }
  }
});
