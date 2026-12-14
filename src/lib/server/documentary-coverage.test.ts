import test from 'node:test';
import assert from 'node:assert/strict';
import { cinematicCoverage } from '../documentary-coverage';
import { planDocumentary, shotLabel, type DirectedShot } from '../documentary-direction';
import { documentaryFoley } from './documentary-foley';
import { sampleShot } from './documentary-review';
import { theatre } from './documentary-theatre';

function shot(words: string): DirectedShot {
  return {
    start: 0,
    end: 190,
    words,
    motif: 'warehouse',
    action: 'read',
    set: 'office',
    variant: 0,
    seed: 33,
    lens: 0,
    emphasis: 'old',
    cast: true,
    wineStory: true,
  };
}
const cut = (words: string) => cinematicCoverage([[shot(words)]])[0][0];

test('only new approvals opt into recorded inserts without changing the timeline', () => {
  const narration = 'The red went from fifty dollars to just under twenty-five.';
  const blocks = [
    {
      index: 0,
      scenes: [
        {
          title: 'Price',
          supporting: '',
          characterIds: [],
          visual: '',
          narration,
          lines: [{ speakerId: 'narrator', text: narration }],
        },
      ],
    },
  ];
  const old = planDocumentary(blocks, [191])[0][0];
  const current = planDocumentary(blocks, [191], true)[0][0];
  assert.equal(old.insert, undefined);
  assert.equal(current.end, 191);
  assert.equal(current.words, old.words);
  assert.equal(current.emphasis, '');
  assert.equal(current.cast, false);
  assert.equal(shotLabel(current), 'Perubahan harga');
  assert.deepEqual(current.insert, {
    kind: 'price',
    title: 'PRICE CHANGE',
    value: '$50',
    note: 'JUST UNDER $25',
    ratio: 0.5,
  });
  assert.equal(cut('It went from 150 dollars to 30 dollars.').insert?.ratio, 0.2);
});

test('illustrated amounts retain units and qualifications and reject incomplete readings', () => {
  assert.equal(cut('A hundred and fifteen dollars a bottle on the menu.').insert?.value, '$115');
  assert.equal(cut('A hundred cases at two dollars each.').insert?.note, '$2 each');
  assert.equal(cut('An asking price of a hundred million dollars.').insert?.value, '$100,000,000');
  const balance = cut('Debts at roughly forty-seven and a half million dollars.').insert;
  assert.equal(balance?.value, '$47,500,000');
  assert.equal(balance?.note, 'roughly');
  assert.equal(cut('They sold about a third of the inventory.').insert?.note, 'approximate');
  for (const words of [
    'The menu read one point five dollars a bottle.',
    'A restaurant charged nearly fifty dollars per bottle.',
    'Sold for twenty twenty dollars.',
    'From fifty dollars to ten thousand cases.',
    'A third of capacity.',
    'Less than a third of the inventory.',
    'The property was never sold for two million dollars.',
    'It was an invitation to cross personal boundaries, not a property sale.',
    'Twenty dollars was enough.',
  ]) {
    assert.equal(cut(words).insert, undefined, words);
  }
});

test('camera and subjects vary across chapters, and titles cannot fool the review', async () => {
  const original = shot('The company raised ten million dollars.');
  const plan = cinematicCoverage([[original], [original, shot('At noon.'), original]]);
  assert.equal(original.insert, undefined);
  assert.equal(plan.flat().filter((s) => s.insert).length, 1);
  assert.equal(plan.flat().filter((s) => s.portrait).length, 1);
  const other = cut('The company raised two million dollars.');
  assert.deepEqual(await sampleShot(plan[0][0]), await sampleShot(other));
  const pour = cut('The host poured two glasses.');
  assert.equal(pour.insert?.kind, 'pour');
  const draw = await theatre(pour);
  const first = Buffer.from(draw(10));
  const last = Buffer.from(draw(185));
  assert.equal(first.length, 1280 * 720 * 3);
  assert.ok(!first.equals(last));
});

test('effects are frame-aligned, deterministic across PCM cuts, and leave narration headroom', () => {
  const gavel = { ...shot('Auction'), action: 'detail', motif: 'auction' } as const;
  const plan = [[shot('Other')], [gavel], [cut('The host poured two glasses.')]];
  const length = 190 * 960 * 2,
    pcm = Buffer.alloc(length * 3);
  const full = documentaryFoley(plan)(pcm);
  assert.ok(pcm.every((x) => !x));
  assert.equal(full.length, pcm.length);
  assert.equal(
    full.subarray(0, length + Math.round(0.484 * 189) * 1920).some((x) => x),
    false,
  );
  assert.ok(full.subarray(length, length * 2).some((x) => x));
  assert.ok(full.subarray(length * 2).some((x) => x));
  const chunk = documentaryFoley(plan),
    divide = length * 2 + (190 * 1920) / 4;
  assert.ok(Buffer.concat([chunk(pcm.subarray(0, divide)), chunk(pcm.subarray(divide))]).equals(full));
  const peak = Buffer.alloc(length, Buffer.from([255, 127]));
  assert.ok(documentaryFoley([[gavel]])(peak).equals(peak));
});
