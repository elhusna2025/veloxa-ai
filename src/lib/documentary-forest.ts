import type { DirectedShot } from './documentary-direction';

export const forestLabels = {
  gate: 'Gerbang hutan',
  trail: 'Jalan setapak',
  spring: 'Aliran mata air',
  spawn: 'Telur katak dan berudu',
  grove: 'Pohon dan akarnya',
  stump: 'Bekas pohon',
  nursery: 'Pekerja merawat semaian',
  sprout: 'Pertumbuhan bibit',
  vigil: 'Tenda dan selimut',
  park: 'Taman kota',
  fence: 'Pagar proyek',
  bench: 'Bangku taman',
  log: 'Kayu bakar',
  medal: 'Medali perdamaian',
  seedlings: 'Barisan bibit',
  gathering: 'Relawan di taman',
} as const;
export type ForestView = keyof typeof forestLabels;

// Choose cutaways from the current phrase. The return to an open gate only
// follows an explicit reopening in the story. Cast members are fictional.
export function forestCoverage(plan: DirectedShot[][]) {
  const text = plan
    .flat()
    .map((s) => s.words)
    .join(' ');
  if (!/\b(forests?|reforestation)\b/i.test(text) || !/\b(seedlings?|saplings?|planting trees)\b/i.test(text))
    return plan;
  const highlands = /\b(Kenya|Kenyan|Nairobi)\b/i.test(text);
  const history: ForestView[] = [];
  let opened = false;
  return plan.map((block) =>
    block.map((s) => {
      const words = s.words;
      if (/\b(reopened|opened to the public)\b/i.test(words)) opened = true;
      const base = { ...s, highlands };
      const choices: ForestView[] = [];
      const add = (...items: ForestView[]) => choices.push(...items);
      if (/\b(gate|entrance|closed to|refused to let)\b/i.test(words)) add('gate', 'trail');
      if (/\b(beads|tadpoles?|eggs?|frogs?)\b/i.test(words)) add('spawn', 'spring');
      if (/\b(streams?|spring|dr[iu]nk|fetch water|clean water)\b/i.test(words)) add('spring', 'grove');
      if (/\b(cut down|trunk|bare|tree gone|tea bushes|coming down)\b/i.test(words)) add('stump', 'grove');
      if (/\b(fig|roots?|oak|hillside)\b/i.test(words)) add('grove', 'trail');
      if (/\b(firewood|fire|wood|twigs|stalks)\b/i.test(words)) add('log', 'stump');
      if (/\b(nobel|peace prize)\b/i.test(words)) add('medal');
      if (
        /\b(seedlings?|nurser\w*|seeds?|pots?|plant\w*|weeding|watered|watering|green belts?|grow|trees)\b/i.test(words)
      )
        add('nursery', 'sprout', 'seedlings', 'grove', 'trail');
      if (/\b(tent|blankets?|fasting|vigil|hunger|freedom corner|mothers)\b/i.test(words))
        add('vigil', 'gathering', 'bench');
      if (/\b(fence|sheet.metal|tower)\b/i.test(words)) add('fence', 'park');
      if (/\b(park|uhuru|demonstrat\w*|protests?|public land)\b/i.test(words)) add('park', 'gathering', 'bench');
      if (/\b(forest|karura|paths?|walking|wild|clearing|quiet)\b/i.test(words)) add('trail', 'grove', 'gate');
      const view =
        (opened && choices.includes('gate') && /\bentrance\b/i.test(words) ? 'gate' : undefined) ??
        choices.find((k) => !history.slice(-4).includes(k)) ??
        choices.find((k) => k !== history.at(-1));
      if (!view) {
        if (
          ['shop', 'cafe', 'bank', 'warehouse', 'cellar', 'auction', 'stage', 'workshop'].includes(s.set) ||
          s.insert?.kind === 'mail'
        ) {
          const pair = (['read', 'write', 'listen', 'brief'] as const)[s.seed % 4];
          const set = ({ read: 'library', write: 'news', listen: 'hall', brief: 'office' } as const)[pair];
          const clean = { ...base, action: pair, set, cast: true };
          delete clean.insert;
          return clean;
        }
        return base;
      }
      const cast = view === 'nursery' || view === 'gathering';
      const variant = history.filter((k) => k === view).length % 3;
      history.push(view);
      const next: DirectedShot = {
        ...base,
        variant,
        forest: view,
        opened,
        cast,
        portrait: false,
        set: view === 'nursery' ? 'farm' : 'land',
        action: view === 'nursery' ? 'pick' : cast ? 'listen' : 'panorama',
      };
      delete next.insert;
      return next;
    }),
  );
}
