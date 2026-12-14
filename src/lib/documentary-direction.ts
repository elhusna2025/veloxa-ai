import { forestCoverage, forestLabels, type ForestView } from './documentary-forest';
import { cinematicCoverage, insertLabels, type Coverage } from './documentary-coverage';
import { documentaryShots, motifs, type Shot, type Motif } from './documentary-shots';
import type { YouTubeScriptBlock } from './youtube-production';

// Fictional extras only. Names never select an actor or a likeness.
export const actions = {
  bid: 'Peserta mengangkat nomor lelang',
  inspect: 'Pembeli memeriksa label',
  pack: 'Pekerja memindahkan peti',
  write: 'Reporter mencatat',
  listen: 'Percakapan di meja',
  read: 'Pembaca membuka berkas',
  sign: 'Petugas menandatangani dokumen',
  serve: 'Pelayan menyajikan minuman',
  sample: 'Petugas meninjau sampel',
  price: 'Kasir memeriksa transaksi',
  call: 'Operator menerima telepon',
  teach: 'Pengajar menunjukkan papan',
  file: 'Petugas menata arsip',
  brief: 'Rapat tim',
  pick: 'Pekerja memeriksa tanaman',
  survey: 'Perencana memeriksa gambar',
  make: 'Perajin memeriksa komponen',
  travel: 'Perjalanan di jalan raya',
  arrive: 'Mendekati bangunan',
  panorama: 'Bentang alam',
  skyline: 'Pemandangan kota',
  detail: 'Detail benda',
  empty: 'Suasana ruang',
  dossier: 'Catatan dan dokumen',
  cargo: 'Muatan di gudang',
} as const;
type Action = keyof typeof actions;
export const sets = {
  auction: 'Balai lelang',
  warehouse: 'Gudang',
  cellar: 'Ruang penyimpanan',
  shop: 'Toko',
  cafe: 'Restoran',
  kitchen: 'Dapur',
  desk: 'Ruang kerja',
  news: 'Redaksi',
  library: 'Perpustakaan',
  bank: 'Bank',
  hall: 'Ruang pertemuan',
  school: 'Kelas',
  workshop: 'Bengkel',
  farm: 'Kebun',
  land: 'Perbukitan',
  town: 'Kota',
  home: 'Rumah',
  road: 'Jalan',
  stage: 'Studio',
  office: 'Kantor',
  lobby: 'Lobi',
  archive: 'Ruang arsip',
  court: 'Ruang sidang',
  orchard: 'Lahan pertanian',
  site: 'Lokasi pembangunan',
} as const;
export type SetName = keyof typeof sets;
export type DirectedShot = Shot & Coverage & {
  set: SetName;
  action: Action;
  cast: boolean;
  variant: number;
  reframed?: boolean;
  wineStory: boolean;
  highlands?: boolean;
  forest?: ForestView;
  opened?: boolean;
};
type Option = [SetName, Action];
type Topic = [RegExp, ...Option[]];
const topics: Topic[] = [
  [
    /\b(warehouse|cases|shipments?|goods|stock|trade|exports?|boxes|cargo|orders?|deliver\w*)\b/i,
    ['warehouse', 'pack'],
    ['warehouse', 'cargo'],
    ['shop', 'price'],
    ['road', 'travel'],
  ],
  [
    /\b(bids?|bidding|auction|bidder|foreclosure|auctioneer|sotheby)\b/i,
    ['auction', 'bid'],
    ['auction', 'write'],
    ['auction', 'empty'],
    ['bank', 'sign'],
  ],
  [/\b(kitchen|cooking|cook|stove|breakfast)\b/i, ['kitchen', 'serve'], ['kitchen', 'empty'], ['kitchen', 'listen']],
  [
    /\b(wedding|dinner|restaurant|lunch|guests?|tables?|meal|banquet|invitation|party|glass|glasses|served)\b/i,
    ['cafe', 'serve'],
    ['hall', 'empty'],
    ['cafe', 'listen'],
    ['kitchen', 'serve'],
  ],
  [
    /\b(reporter|newspaper|magazine|journalist|columnist|interview|editor|press|article)\b/i,
    ['news', 'write'],
    ['cafe', 'listen'],
    ['news', 'read'],
    ['news', 'call'],
  ],
  [
    /\b(wine|wines|bottles?|cellar|vintage|winemakers?|winery|labels?|tast\w*|champagne|blend)\b/i,
    ['cellar', 'inspect'],
    ['shop', 'sample'],
    ['cellar', 'empty'],
    ['cafe', 'serve'],
    ['shop', 'inspect'],
  ],
  [
    /\b(vines?|vineyards?|grapes?|plant\w*|farm\w*|crops?|harvest|gardens?|fields?)\b/i,
    ['farm', 'pick'],
    ['farm', 'panorama'],
    ['orchard', 'survey'],
    ['orchard', 'panorama'],
  ],
  [
    /\b(estate|house|homes?|mansion|palace|rented|rooms?|kitchen|residence|living|marriage|family|mother|father)\b/i,
    ['home', 'arrive'],
    ['library', 'empty'],
    ['kitchen', 'empty'],
    ['home', 'empty'],
  ],
  [
    /\b(development|model home|build\w*|built|plans?|buyers|neighborhood|property|properties|construct\w*)\b/i,
    ['site', 'survey'],
    ['site', 'arrive'],
    ['office', 'brief'],
    ['lobby', 'empty'],
  ],
  [
    /\b(land|hill\w*|miles|acres|valley|mountain\w*|county|countryside|ocean|landscape)\b/i,
    ['land', 'panorama'],
    ['road', 'travel'],
    ['site', 'survey'],
  ],
  [
    /\b(bank\w*|claims?|lenders?|loans?|debt\w*|borrow\w*|fund\w*|credit|finance|financial|investment)\b/i,
    ['bank', 'sign'],
    ['bank', 'brief'],
    ['bank', 'arrive'],
    ['office', 'read'],
    ['desk', 'dossier'],
  ],
  [
    /\b(court|judge|lawyers?|trial|verdict|law|lawyer|jurors?|ministry|government|federal|president|white house)\b/i,
    ['court', 'empty'],
    ['court', 'write'],
    ['bank', 'arrive'],
    ['archive', 'file'],
  ],
  [
    /\b(papers?|paperwork|names?|rights?|filed|agreements?|contracts?|letters?|records?|documents?|signed|ownership|title|divorce|owners?)\b/i,
    ['archive', 'file'],
    ['desk', 'dossier'],
    ['desk', 'sign'],
    ['library', 'read'],
  ],
  [
    /\b(shops?|store\w*|price\w*|costs?|pay\w*|paid|cash|customers?|retail\w*|selling|sale\w*|bought|buy|sold|supply|dollars?|profit\w*|value\w*|market\w*)\b/i,
    ['shop', 'price'],
    ['desk', 'write'],
    ['office', 'brief'],
    ['shop', 'empty'],
    ['bank', 'read'],
  ],
  [
    /\b(cars?|trucks?|ride\w*|roads?|delivery|journey|driv\w*|traffic|transport\w*|motors?|airport|passengers?|travel\w*)\b/i,
    ['road', 'travel'],
    ['town', 'travel'],
    ['workshop', 'make'],
    ['office', 'call'],
  ],
  [
    /\b(office\w*|business|workers?|company|team|director|employed|employees|met|partners?|service|industry|meeting)\b/i,
    ['office', 'brief'],
    ['hall', 'listen'],
    ['office', 'call'],
    ['town', 'skyline'],
  ],
  [
    /\b(telephon\w*|call\w*|phone\w*|internet|software|digital|technology|app|computers?|online|platform|network)\b/i,
    ['office', 'call'],
    ['news', 'brief'],
    ['workshop', 'make'],
  ],
  [
    /\b(school\w*|classroom|books?|students?|children|education|teachers?|college|universit\w*)\b/i,
    ['school', 'teach'],
    ['library', 'read'],
    ['school', 'empty'],
  ],
  [
    /\b(machinery|machines?|engine|engineers?|factory|fabricat\w*|design\w*|tools?|invent\w*)\b/i,
    ['workshop', 'make'],
    ['workshop', 'survey'],
    ['warehouse', 'pack'],
  ],
  [
    /\b(city|cities|street\w*|london|new york|angeles|downtown|hotels?|country|world|capital|state\w*)\b/i,
    ['town', 'skyline'],
    ['town', 'travel'],
    ['lobby', 'empty'],
  ],
  [
    /\b(said|asked|talk\w*|friends?|remember\w*|spoke|discuss\w*|advice|explained|speak\w*|interview\w*|visited)\b/i,
    ['cafe', 'listen'],
    ['news', 'write'],
    ['desk', 'call'],
    ['hall', 'brief'],
  ],
];
const general: Option[] = [
  ['library', 'read'],
  ['desk', 'dossier'],
  ['archive', 'file'],
  ['office', 'empty'],
  ['news', 'write'],
  ['library', 'empty'],
  ['desk', 'read'],
  ['archive', 'empty'],
  ['desk', 'write'],
  ['news', 'dossier'],
  ['library', 'dossier'],
  ['archive', 'read'],
  ['office', 'file'],
  ['office', 'read'],
  ['news', 'empty'],
  ['desk', 'file'],
  ['office', 'write'],
];
const objects: Motif[] = ['auction', 'wine', 'table', 'money', 'key', 'camera', 'books', 'ledger', 'network', 'clock'];
const noPeople: Action[] = ['travel', 'arrive', 'panorama', 'skyline', 'detail', 'empty', 'dossier', 'cargo'];
const family = (s: DirectedShot) => (s.action === 'detail' ? s.motif : s.action);
export function shotLabel(s: DirectedShot) {
  if (s.forest) return forestLabels[s.forest];
  if (s.insert) return insertLabels[s.insert.kind];
  return s.action === 'detail' ? motifs[s.motif][0] : sets[s.set] + ' · ' + actions[s.action];
}

// Both the Studio preview and the worker consume a flat recording timeline.
export function planDocumentary(blocks: Pick<YouTubeScriptBlock, 'index' | 'scenes'>[], frames?: number[], cinematic = false) {
  let cursor = 0;
  const timings =
    frames &&
    blocks.map((block) => {
      const start = cursor;
      cursor += block.scenes.length;
      return frames.slice(start, cursor);
    });
  const plan = directDocumentary(blocks, timings);
  return cinematic ? forestCoverage(cinematicCoverage(plan)) : plan;
}

// Rank against the entire preceding film. A lens change never counts as a new scene.
export function directDocumentary(
  blocks: Pick<YouTubeScriptBlock, 'index' | 'scenes'>[],
  frames?: number[][],
): DirectedShot[][] {
  const raw = blocks.map((b, i) => documentaryShots(b, frames?.[i]));
  const film = raw.flat(),
    history: DirectedShot[] = [],
    counts = new Map<string, number>();
  const wineStory = /\b(wines?|winery|vineyards?|winemaker|champagne)\b/i.test(film.map((s) => s.words).join(' '));
  const count = (k: string) => counts.get(k) ?? 0;
  return raw.map((block) =>
    block.map((shot) => {
      const i = history.length,
        prev = history.at(-1);
      const nearby = [film[i - 1]?.words, film[i + 1]?.words].join(' ');
      let best: DirectedShot | undefined,
        high = -Infinity;
      function offer([set, action]: Option, weight: number, motif = shot.motif) {
        const cast = !noPeople.includes(action);
        const candidate = { ...shot, set, action, cast, motif, wineStory, variant: 0 };
        const id = family(candidate),
          pair = set + '/' + id;
        if (
          prev &&
          (family(prev) === id ||
            (prev.set === set && set !== 'stage') ||
            (action === 'detail' && prev.action === 'detail'))
        )
          return;
        if (history.slice(-7).some((p) => p.set === set && family(p) === id)) return;
        if (weight < 68 && history.slice(-12).some((p) => p.set === set && family(p) === id)) weight -= 30;
        if (action === 'detail' && history.slice(-3).some((p) => p.action === 'detail')) return;
        const recent = history.slice(-6);
        let score = weight - count(pair) * 2.1 - count('a' + id) * 1.14 - count('s' + set) * 0.82;
        for (const [j, p] of recent.reverse().entries()) {
          if (family(p) === id) score -= 18 / (1 + j * 0.45);
          if (set === p.set) score -= 11 / (1 + j * 0.5);
          if (cast === p.cast) score -= 3 / (1 + j);
        }
        if (action === 'detail' && history.slice(-4).some((p) => p.action === 'detail')) score -= 32;
        if (score <= high) return;
        const occurrence = count(pair);
        const variant = occurrence % 3;
        let lens = shot.lens;
        const previousUse = history
          .slice(-40)
          .reverse()
          .find((p) => p.set === set && family(p) === id);
        while (prev?.lens === lens || previousUse?.lens === lens) lens = (lens + 1) % 4;
        best = { ...candidate, lens, variant };
        high = score;
      }
      for (const [pattern, ...options] of topics) {
        const hits = shot.words.match(new RegExp(pattern.source, 'gi'))?.length ?? 0;
        const weight = hits ? 46 + Math.min(3, hits) * 6 : pattern.test(nearby) ? 18 : 0;
        if (!hits && options.some(([set]) => ['court', 'auction', 'school', 'workshop', 'kitchen'].includes(set)))
          continue;
        if (weight) options.forEach((o, j) => offer(o, weight - j * 2));
      }
      for (const m of objects)
        if (
          motifs[m][1].test(shot.words) &&
          (m !== 'key' || /\bkeys?\b/i.test(shot.words)) &&
          (m !== 'clock' || /\b(clock|hours?|midnight|morning)\b/i.test(shot.words))
        )
          offer(['stage', 'detail'], m === 'auction' || shot.emphasis ? 50 : 42, m);
      if (
        /\b(auction|warehouse|wine|bottles?|prices?|buyers?|sold|sale)\b/i.test(shot.words) &&
        /\b(cases|hundred cases|shipment|inventory|harvests?)\b/i.test(shot.words)
      )
        offer(['warehouse', 'cargo'], 71);
      if (/\b(planting|planted|plant the|vines|crops?)\b/i.test(shot.words)) offer(['farm', 'pick'], 81);
      if (/\b(telephon\w*|calls?|phoned?)\b/i.test(shot.words)) offer(['office', 'call'], 76);
      if (/\b(reporters?|article|interview|journalist)\b/i.test(shot.words)) offer(['news', 'read'], 72);
      if (/\b(rehearsal|wedding|banquet|guests|dinner)\b/i.test(shot.words)) offer(['hall', 'empty'], 78);
      if (/\b(sotheby|foreclosure|auction)\b/i.test(shot.words)) offer(['auction', 'bid'], 84);
      if (/\b(bank|banks|lenders?|claims?|debt\w*)\b/i.test(shot.words)) offer(['bank', 'brief'], 74);
      if (/\b(trunk|drive|driving|road|roadside)\b/i.test(shot.words)) offer(['road', 'travel'], 74);
      if (/\b(vineyard|vines|acres|harvest|crop|planted)\b/i.test(shot.words)) offer(['farm', 'panorama'], 68);
      if (/\b(bids?|bidder|auctioneer)\b/i.test(shot.words)) offer(['auction', 'bid'], 95);
      if (/\b(stops the bidding|hammer|gavel|verdict)\b/i.test(shot.words)) offer(['stage', 'detail'], 110, 'auction');
      if (/\b(white house|government|capitol)\b/i.test(shot.words)) offer(['bank', 'arrive'], 90);
      if (/\b(mansion|albemarle house|model house|built a home|estate)\b/i.test(shot.words))
        offer(['home', 'arrive'], 77);
      if (/\b(reporter|newspaper|columnist)\b/i.test(shot.words)) offer(['news', 'write'], 71);
      if (/\b(warehouse|cargo|crates)\b/i.test(shot.words)) offer(['warehouse', 'pack'], 76);
      if (/\b(farm shop|shop|retailer|sold out)\b/i.test(shot.words)) offer(['shop', 'price'], 72);
      if (/\b(kitchen|poured|cooking)\b/i.test(shot.words)) {
        offer(['kitchen', 'listen'], 103);
        offer(['kitchen', 'serve'], 108);
        offer(['kitchen', 'empty'], 110);
        if (wineStory && /\b(glasses|poured)\b/i.test(shot.words)) offer(['stage', 'detail'], 140, 'table');
      }
      for (const option of general) offer(option, 5);
      if (!best) throw Error('Tidak ada variasi adegan untuk bidikan ini.');
      const pick: DirectedShot = best;
      if (
        pick.action !== 'detail' &&
        (pick.emphasis.length > 32 ||
          history.slice(-5).some((p) => p.emphasis === pick.emphasis) ||
          history.at(-1)?.emphasis)
      )
        pick.emphasis = '';
      if (pick.action === 'detail' && pick.emphasis.length > 26) pick.emphasis = '';
      for (const k of [pick.set + '/' + family(pick), 'a' + family(pick), 's' + pick.set]) counts.set(k, count(k) + 1);
      history.push(pick);
      return pick;
    }),
  );
}

export type ShotReview = {
  checked: number;
  total: number;
  changes: { index: number; lens: number; variant: number }[];
  similar: number[];
};

export function reviewedPlan(plan: DirectedShot[][], review?: ShotReview) {
  if (!review?.changes.length) return plan;
  const edits = new Map(review.changes.map((change) => [change.index, change]));
  let index = 0;
  return plan.map((block) =>
    block.map((shot) => {
      const edit = edits.get(index++);
      return edit ? { ...shot, reframed: true, lens: edit.lens, variant: edit.variant } : shot;
    }),
  );
}
