import type { YouTubeScriptBlock } from './youtube-production';

export const shotFrames = 8 * 25;
export const motifs = {
  warehouse: ['Gudang dan peti', /\b(warehouse|boxes|cases|shipping|delivery|cargo|factory|goods|stockpile)\b/i],
  wine: ['Botol anggur', /\b(wine|wines|bottles?|cellar|champagne|winemaker|vintage)\b/i],
  auction: ['Palu lelang', /\b(auction|bids?|bidder|bidding|judge|ruling|court|lawsuit|verdict)\b/i],
  estate: [
    'Rumah dan perkebunan',
    /\b(estate|mansion|home|homes|house|household|property|properties|palace|rooms?)\b/i,
  ],
  vineyard: [
    'Barisan tanaman',
    /\b(winery|vineyards?|grapes?|fields?|farms?|crops?|harvest|land|acres?|forest|garden|valley)\b/i,
  ],
  bank: [
    'Gedung institusi',
    /\b(bank|lender|institution|government|president|federal|ministry|parliament|white house|state house)\b/i,
  ],
  money: [
    'Koin dan nilai',
    /\b(debt|loans?|dollars?|money|cash|cost|payment|billion|million|wealth|worth|prices?|profits?|paid|pay|bought|sold|credit|income|salary|funds?|financial)\b|\$\d/i,
  ],
  ledger: [
    'Arsip dokumen',
    /\b(papers?|letters?|deal|signed|contract|documents?|records?|filing|filed|divorce|bankruptcy|agreement|names?|lawyer|rights|license)\b/i,
  ],
  city: [
    'Cakrawala kota',
    /\b(city|downtown|london|york|offices?|business|company|building|tower|industry|market|capital|street|empire|town|hotel)\b/i,
  ],
  books: [
    'Koleksi buku',
    /\b(books?|libraries|library|school|read|learn|teachers?|students?|college|university|education|magazine|newspaper|story)\b/i,
  ],
  road: [
    'Perjalanan',
    /\b(roads?|cars?|trucks?|driving|driver|traveled|travel|journey|moved|miles?|highway|crossed|motor|drove|left|arrived|marathon)\b/i,
  ],
  clock: [
    'Waktu',
    /\b(time|days?|later|earlier|years?|months?|weeks?|hours?|minutes?|morning|evening|night|decade|before|after|today|[12]\d{3})\b/i,
  ],
  camera: [
    'Kamera film',
    /\b(movie|film|photograph|hollywood|cinema|camera|screen|television|picture|studio|watched|media)\b/i,
  ],
  network: [
    'Jaringan',
    /\b(online|internet|app|facebook|friends|users|platform|social|connection|connected|network|computers?|software|data|digital|website)\b/i,
  ],
  key: [
    'Kunci',
    /\b(ownership|owned|keys?|doors?|owner|control|opened|lost|kept|returned|sold|locked|access|chance)\b/i,
  ],
  table: [
    'Jamuan',
    /\b(guests?|served|dinner|tables?|restaurant|lunch|party|wedding|glasses|meal|dining|celebration)\b/i,
  ],
} as const;
export type Motif = keyof typeof motifs;
export const lenses = ['Bidikan lebar', 'Detail', 'Sudut tinggi', 'Kamera menyamping'] as const;
export type Shot = {
  start: number;
  end: number;
  motif: Motif;
  lens: number;
  seed: number;
  emphasis: string;
  words: string;
};
const keys = Object.keys(motifs) as Motif[];
const number =
  /\b(?:(?:a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|and)[ -]){1,4}(?:dollars?(?: a case)?|cases|acres|years|miles|percent)\b|\$[\d,]+(?:\.\d+)?(?: (?:million|billion))?|\b(?:1[89]|20)\d\d\b/i;
const place =
  /\b(?:White House|Madison County|New York|London|Virginia|Hollywood|Wimbledon|Washington|California|Charlottesville)\b/i;
function hash(s: string) {
  let seed = 2166136261;
  for (let i = 0; i < s.length; i++) seed = Math.imul(seed ^ s.charCodeAt(i), 16777619);
  return seed >>> 0;
}
// Visual cuts live on the audio timebase, independently of subtitle / TTS boundaries.
export function documentaryShots(block: Pick<YouTubeScriptBlock, 'scenes' | 'index'>, actual?: number[]): Shot[] {
  const parts = block.scenes.map((s) => s.narration.trim().split(/\s+/));
  if (!parts.length) return [];
  const recorded = actual?.length === parts.length && actual.every((v) => Number.isSafeInteger(v) && v > 0);
  const totalWords = parts.reduce((sum, words) => sum + words.length, 0);
  const durations = recorded ? actual! : parts.map((words) => (words.length * 1500) / totalWords);
  const total = Math.round(durations.reduce((a, b) => a + b, 0));
  const count = Math.max(1, Math.round(total / shotFrames));
  let offset = 0;
  const tokens = parts.flatMap((words, i) => {
    const start = offset;
    offset += durations[i];
    return words.map((word, j) => ({ word, frame: start + (durations[i] * (j + 0.5)) / words.length }));
  });
  const text = tokens.map((t) => t.word).join(' ');
  // Match complete phrases before cutting so a cut inside a price cannot change the amount.
  const amounts = Array.from(text.matchAll(new RegExp(number.source, 'gi')))
    .filter((m) => !/^(?:and|hundred|thousand|million|billion) /i.test(m[0]))
    .map((m) => ({ phrase: m[0], frame: tokens[text.slice(0, m.index).split(' ').length - 1].frame }));
  const context = keys.filter((k) => motifs[k][1].test(text));
  const result: Shot[] = [];
  for (let i = 0; i < count; i++) {
    const start = Math.round((i * total) / count),
      end = Math.round(((i + 1) * total) / count);
    const words = tokens
      .filter((t) => t.frame >= start && t.frame < end)
      .map((t) => t.word)
      .join(' ');
    const seed = hash(block.index + '/' + i + '/' + words);
    const prev = result.at(-1)?.motif;
    const matches = keys.filter((k) => motifs[k][1].test(words));
    const choices = matches.length ? matches : context;
    const fallback: Motif[] = ['clock', 'ledger', 'camera', 'books', 'key'];
    const pool = choices.length ? choices : fallback;
    const fresh = pool.filter((k) => !result.slice(-3).some((s) => s.motif === k));
    const motif = fresh[0] ?? pool.find((k) => k !== prev) ?? pool[0];
    const amount = amounts.find((m) => m.frame >= start && m.frame < end)?.phrase;
    const emphasis = i % 3 === 0 && i !== 0 ? '' : (amount ?? words.match(place)?.[0] ?? '');
    result.push({
      start,
      end,
      words,
      seed,
      motif,
      lens: (i + block.index * 3) % lenses.length,
      emphasis:
        !(result.at(-1)?.emphasis && result.at(-2)?.emphasis) &&
        emphasis.length <= 32 &&
        result.at(-1)?.emphasis !== emphasis
          ? emphasis
          : '',
    });
  }
  return result;
}
