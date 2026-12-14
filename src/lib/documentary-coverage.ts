import type { DirectedShot } from './documentary-direction';

export const insertLabels = {
  price: 'Perubahan harga',
  menu: 'Daftar harga restoran',
  stock: 'Persediaan dan penjualan',
  mail: 'Undangan bersegel',
  model: 'Rancangan bangunan',
  parcels: 'Pembagian tanah',
  lot: 'Meja dalam katalog lelang',
  ledger: 'Rincian keuangan',
  clock: 'Waktu di ruang kerja',
  pour: 'Dua gelas di meja',
  cases: 'Jumlah dan harga per peti',
} as const;
export type Insert = { kind: keyof typeof insertLabels; title?: string; value?: string; note?: string; ratio?: number };
export type Coverage = { insert?: Insert; portrait?: boolean };

const units =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const scales: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9 };
const words = [...units, ...tens, 'hundred', ...Object.keys(scales), 'a', 'and', 'half'].join('|');
const number = '(?:[0-9]+(?:,[0-9]{3})*(?:[.][0-9]+)?|(?:(?:' + words + ')[ -]){0,11}(?:' + words + '))';

// Parse only a complete quantity, with an explicit unit. Fall back to the original
// direction if a fragment or an unsupported expression could change its meaning.
function quantity(value: string) {
  if (/^\d/.test(value)) {
    const n = Number(value.replaceAll(',', ''));
    return n <= 1e12 && !/\.\d{3}/.test(value) ? n : undefined;
  }
  const tokens = value.toLowerCase().split(/[ -]/);
  let total = 0,
    group = 0,
    lastScale = Infinity;
  for (const [i, w] of tokens.entries()) {
    const prev = tokens[i - 1],
      next = tokens[i + 1];
    if (
      w === 'and' &&
      (prev === 'hundred' || scales[prev] || (group && next === 'a' && tokens[i + 2] === 'half')) &&
      next
    )
      continue;
    if (
      (units.includes(w) || tens.includes(w)) &&
      (units.includes(prev) || tens.includes(prev)) &&
      !(tens.includes(prev) && units.indexOf(w) > 0 && units.indexOf(w) < 10)
    )
      return;
    if (w === 'a' && i && prev !== 'and') return;
    if (w === 'half' && next && !scales[next]) return;
    if (w === 'hundred' && prev !== 'a' && !(units.indexOf(prev) > 0 && units.indexOf(prev) < 10)) return;
    if (w === 'a' && tokens[i + 1] === 'half') {
      group += 0.5;
      continue;
    }
    if (w === 'half' && tokens[i - 1] === 'a') continue;
    if (w === 'a' && (tokens[i + 1] === 'hundred' || scales[tokens[i + 1]])) group++;
    else if (units.includes(w)) group += units.indexOf(w);
    else if (tens.includes(w)) group += 10 * (tens.indexOf(w) + 2);
    else if (w === 'hundred' && group > 0 && group < 10) group *= 100;
    else if (scales[w] && group && lastScale > scales[w]) {
      lastScale = scales[w];
      total += group * lastScale;
      group = 0;
    } else return;
  }
  const result = total + group;
  if (result > 0 && result <= 1e12) return result;
}
const amount = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const reduction = new RegExp(
  '\\bfrom (' + number + ') dollars? to (just under |under |about )?(' + number + ')(?: dollars?)?(?=[.,!?]|$)',
  'i',
);
const bottlePrice = new RegExp('\\b(' + number + ') dollars? (?:a|per) bottle\\b', 'i');
const lots = new RegExp('\\b(' + number + ') cases at (' + number + ') dollars? each\\b', 'i');
const balance = new RegExp(
  '\\b(asking price of|debts? (?:of|at)|sold for|valued at|raised|revenue of|profit of) (roughly |about |nearly |over )?(' +
    number +
    ') dollars?\\b',
  'i',
);

function invalidPrefix(text: string, index: number) {
  return /(?:\d[., -]?|\b(?:point|and a half|minus|not|nearly|under|over|about|around|roughly|than|at least|almost|hundred|thousand|million|billion)[ -])$/i.test(
    text.slice(0, index),
  );
}

function illustration(s: DirectedShot): Insert | undefined {
  const text = s.words;
  // Do not turn a denial, counterfactual or a range into a single stated fact.
  const negative = /\b(?:not|never|no longer|would have|could have|didn['’]t|wasn['’]t|between|instead of)\b/i;
  if (negative.test(text) && /\b(?:dollars?|inventory|poured|invitation)\b/i.test(text)) return;
  if (s.wineStory && /\bpoured two glasses\b/i.test(text)) return { kind: 'pour' };
  const drop = text.match(reduction);
  if (drop) {
    const from = quantity(drop[1]),
      to = quantity(drop[3]);
    if (from && to && from > to)
      return {
        kind: 'price',
        title: 'PRICE CHANGE',
        ratio: to / from,
        value: amount(from),
        note: (drop[2] ?? '').toUpperCase() + amount(to),
      };
  }
  const menu = text.match(bottlePrice);
  if (menu && !invalidPrefix(text, menu.index!) && /\b(?:menu|restaurant|diner)\b/i.test(text)) {
    const n = quantity(menu[1]);
    if (n) return { kind: 'menu', title: 'ON THE MENU', value: amount(n), note: 'per bottle' };
  }
  const cases = text.match(lots);
  if (cases && !invalidPrefix(text, cases.index!)) {
    const n = quantity(cases[1]),
      unit = quantity(cases[2]);
    if (n && unit)
      return {
        kind: 'cases',
        title: 'THE LOT',
        value: n.toLocaleString('en-US') + ' cases',
        note: amount(unit) + ' each',
      };
  }
  const entry = text.match(balance);
  if (entry) {
    const n = quantity(entry[3]),
      label = entry[1].toLowerCase();
    if (n)
      return {
        kind: 'ledger',
        title: label.replace(/ (?:of|at|for)$/, '').toUpperCase(),
        value: amount(n),
        note: entry[2]?.trim() || '',
      };
  }
  if (
    !/\b(?:under|over|less than|more than|almost|nearly) (?:a|one) third/i.test(text) &&
    /\b(?:about |roughly )?(?:a|one) third of (?:its |the )?inventory\b/i.test(text)
  )
    return {
      kind: 'stock',
      title: 'SHARE OF INVENTORY',
      value: '1 in 3',
      note: /\b(about|roughly)\b/i.test(text) ? 'approximate' : '',
    };
  if (s.action !== 'bid' && /\b(marble[ -]topped table|that table without buying)\b/i.test(text))
    return { kind: 'lot' };
  if (s.action !== 'arrive' && /\b(model (?:house|home)|architectural plans|blueprints?)\b/i.test(text))
    return { kind: 'model' };
  if (/\b(property lines|land parcels|property boundaries|parts of the property)\b/i.test(text))
    return { kind: 'parcels' };
  if (/\b(invitation|sealed envelope|mailbox|postage stamp)\b/i.test(text)) return { kind: 'mail' };
  if (/\b(?:two in the morning|midnight|two a\.m\.)/i.test(text))
    return { kind: 'clock', value: /midnight/i.test(text) ? '00' : '02' };
}

// Keep the original script, subjects and timings. No proper name triggers an insert.
export function cinematicCoverage(plan: DirectedShot[][]) {
  const uses = new Map<string, number>(),
    last = new Map<string, number>();
  let index = -1,
    previous = -10,
    close = -10;
  return plan.map((block) =>
    block.map((s) => {
      index++;
      const insert = illustration(s);
      if (
        insert &&
        (index - previous > 1 ||
          insert.kind === 'pour' ||
          (insert.kind === 'ledger' && last.get('lot') === index - 1)) &&
        index - (last.get(insert.kind) ?? -100) >= (insert.kind === 'ledger' ? 14 : 48)
      ) {
        previous = index;
        last.set(insert.kind, index);
        return { ...s, cast: false, emphasis: '', insert };
      }
      const n = uses.get(s.action) ?? 0;
      uses.set(s.action, n + 1);
      if (
        s.cast &&
        n % 2 === 1 &&
        index - close >= 5 &&
        ['brief', 'listen', 'file', 'read', 'inspect'].includes(s.action)
      ) {
        close = index;
        return { ...s, portrait: true };
      }
      return s;
    }),
  );
}
