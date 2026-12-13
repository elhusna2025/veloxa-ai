import { z } from 'zod';
export const formats = {
  youtube: ['YouTube panjang · 16:9', 1280, 720],
  shorts: ['YouTube Shorts · 9:16', 720, 1280],
  instagram: ['Instagram Reels · 9:16', 720, 1280],
  facebook: ['Facebook Reels · 9:16', 720, 1280],
  tiktok: ['TikTok · 9:16', 720, 1280],
  feed: ['Instagram Feed · 4:5', 1080, 1350],
  square: ['Promosi · 1:1', 1080, 1080],
} as const;
export const genres = {
  drama: 'Drama kehidupan',
  business: 'Bedah usaha',
  success: 'Kisah sukses',
  collapse: 'Kebangkrutan',
  biography: 'Biografi',
  history: 'Sejarah',
  education: 'Edukasi keuangan',
  inspiration: 'Inspirasi',
  mystery: 'Misteri',
  facts: 'Fakta unik',
  product: 'Promosi produk',
  tutorial: 'Tutorial',
};
export const styles = {
  auto: 'Dawnwritten Cinematic · Otomatis',
  city: 'Kota 3D sinematik',
  acting: 'Karakter 3D',
  graph: 'Grafik data',
  shop: 'Bisnis isometrik',
  map: 'Peta rute',
  type: 'Tipografi bergerak',
  cartoon: 'Kartun 2D',
  board: 'Papan tulis',
  shadow: 'Siluet',
  paper: 'Potongan kertas',
  product: 'Produk 3D',
  info: 'Infografik',
  rain: 'Suasana kota',
  time: 'Linimasa',
};
export const actions = {
  alone: 'Menunduk',
  notice: 'Menoleh',
  touch: 'Sentuh bahu',
  give: 'Serahkan benda',
  smile: 'Tersenyum',
  walk: 'Berjalan berdua',
};
export const moods = { sad: 'Sedih', tense: 'Tegang', still: 'Tenang', light: 'Penuh harapan', bright: 'Bahagia' };
export const props = { cup: 'Cangkir', letter: 'Surat', box: 'Kotak', flower: 'Bunga' };
export const places = { cafe: 'Kedai kopi', store: 'Toko', office: 'Kantor', stop: 'Halte' };
export const castLooks = { bun: 'Sanggul', curls: 'Ikal', short: 'Pendek', silver: 'Perak' };
const keys = <T extends Record<string, unknown>>(map: T) => z.enum(Object.keys(map) as (keyof T & string)[]);
const actor = z.object({
  hair: keys(castLooks),
  skin: z.enum(['honey', 'umber', 'peach']),
  coat: z.enum(['rust', 'teal', 'plum', 'navy']),
});
const scene = z.object({
  text: z.string().max(160),
  seconds: z.number().int().min(3).max(24),
  style: keys(styles),
  action: keys(actions),
  mood: keys(moods),
  prop: keys(props),
  place: keys(places),
  headline: z.string().max(46),
  detail: z.string().max(54),
  values: z.array(z.number().finite().min(-1e9).max(1e9)).max(8),
});
export const filmSchema = z.object({
  title: z.string().max(90),
  genre: keys(genres),
  format: keys(formats),
  style: keys(styles),
  lead: actor,
  other: actor,
  scenes: z.array(scene).min(1).max(1800),
});
export type Film = z.infer<typeof filmSchema>;
export type Scene = Film['scenes'][number];
export type Look = Film['lead'];
export type Cut = Scene & { style: Exclude<Scene['style'], 'auto'>; index: number; start: number };
export const duration = (film: Film) => film.scenes.reduce((n, s) => n + s.seconds, 0);
export function stamp(s: number) {
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
}

function gesture(t: string): Scene['action'] {
  if (/shoulder|bahu|pundak/.test(t)) return 'touch';
  if (/walked|berjalan|melangkah/.test(t)) return 'walk';
  if (/\b(gave|handed|passes|handing|offered|menyodorkan|memberi(kan)?|menyerahkan)\b/.test(t)) return 'give';
  if (/smil|senyum|tertawa/.test(t)) return 'smile';
  if (/\b(noticed?|looked up|turned|menoleh|mendongak)\b/.test(t)) return 'notice';
  return 'alone';
}
function numbers(text: string) {
  // Ignore monetary punctuation we cannot parse unambiguously. No invented trend points.
  return Array.from(text.matchAll(/(?:^|\s|[$€£])(-?\d+(?:[.,]\d+)*)(?=%?([.!?,;:]?(?:\s|$)))/gu), (m) => m[1])
    .filter((n) => !/[.,]/.test(n) || /^-?\d+\.\d{1,2}$/.test(n))
    .map(Number)
    .filter((n) => Math.abs(n) <= 1e9)
    .slice(0, 8);
}
export function describe(text: string, patch: Partial<Scene> = {}): Scene {
  const t = text.toLowerCase();
  const place = /halte|bus stop/.test(t)
    ? 'stop'
    : /toko|store|shop/.test(t)
      ? 'store'
      : /office|kantor/.test(t)
        ? 'office'
        : 'cafe';
  const mood = /cried|cry|grief|lost|alone|sedih|tangis|menangis|kehilangan|sendiri|wafat|died/.test(t)
    ? 'sad'
    : /rugi|jatuh|bangkrut|broke|debt|drop|takut|afraid|close|gagal|down/.test(t)
      ? 'tense'
      : /smil|senyum|profit|bahagia|berhasil|won/.test(t)
        ? 'bright'
        : /hope|harapan|new|kembali|again|together/.test(t)
          ? 'light'
          : 'still';
  return {
    text,
    seconds: Math.min(24, Math.max(5, Math.ceil(text.trim().split(/\s+/).length / 2.45))),
    style: 'auto',
    action: gesture(t),
    mood,
    prop: /letter|surat|note|envelope/.test(t)
      ? 'letter'
      : /flower|bunga/.test(t)
        ? 'flower'
        : /box|kado|gift|kotak/.test(t)
          ? 'box'
          : 'cup',
    place,
    headline: '',
    detail: '',
    values: numbers(text),
    ...patch,
  };
}
// Resolve from the spoken/caption text before considering genre. Overrides are explicit.
function choose(s: Scene, genre: Film['genre'], index: number): Cut['style'] {
  const t = s.text.toLowerCase();
  if (s.action !== 'alone' || /tears|cried|menangis|tangis|grief|sendiri|alone|halte|bus stop/.test(t))
    return 'acting';
  if (/\b(route|across|delivered|delivery|rute|menuju|melintasi|pengiriman|perjalanan)\b/.test(t)) return 'map';
  if (/\b(18|19|20)\d{2}\b/.test(t) && s.values.every((v) => v > 1799 && v < 2100)) return 'time';
  if (s.values.length > 1) return 'graph';
  if (s.values.length) return 'info';
  if (/\b(rain(y|ing)?|hujan|storm|malam|nightfall)\b/.test(t)) return 'rain';
  if (/kedai|warung|café|cafe|bakery|shop|store|toko|kantor|office/.test(t)) return 'shop';
  if (/kota|skyline|city|buildings|downtown|gedung/.test(t)) return 'city';
  if (/coffee|kopi|flower|cup|cangkir|bunga|kotak|hadiah/.test(t)) return 'product';
  if (/\?|[“”"]/.test(t)) return 'type';
  const sequence: Record<Film['genre'], Cut['style'][]> = {
    business: ['shop', 'type', 'city'],
    success: ['city', 'type', 'shop'],
    collapse: ['rain', 'city', 'type'],
    biography: ['paper', 'type', 'city'],
    history: ['paper', 'city', 'type'],
    education: ['board', 'type'],
    mystery: ['shadow', 'rain', 'type'],
    facts: ['type', 'board'],
    product: ['product', 'type', 'shop'],
    drama: ['acting', 'rain', 'type'],
    inspiration: ['city', 'type', 'acting'],
    tutorial: ['board', 'cartoon', 'type'],
  };
  const options = sequence[genre];
  return options[index % options.length];
}
export function direct(film: Film): Cut[] {
  let start = 0;
  return film.scenes.map((s, index) => {
    const requested = s.style === 'auto' ? film.style : s.style;
    const style = requested === 'auto' ? choose(s, film.genre, index) : requested;
    const cut = { ...s, style, index, start };
    start += s.seconds;
    return cut;
  });
}
export function issues(c: Cut): string[] {
  const feedback = [];
  if (!c.text.trim()) feedback.push('Isi teks adegan.');
  if (c.text.trim().split(/\s+/).length > c.seconds * 3)
    feedback.push('Tambah durasi atau ringkas teks agar mudah dibaca.');
  if (c.style === 'graph' && c.values.length < 2) feedback.push('Grafik memerlukan sedikitnya dua angka.');
  if (c.style === 'info' && !c.values.length) feedback.push('Isi angka untuk infografik.');
  if (c.style === 'time' && !c.values.length && !c.headline) feedback.push('Masukkan tahun atau periode.');
  if (c.style === 'map' && (!c.headline.trim() || !c.detail.trim()))
    feedback.push('Isi titik awal dan tujuan rute.');
  const want = gesture(c.text.toLowerCase());
  if (['give', 'touch', 'walk'].includes(want) && c.style === 'acting' && want !== c.action)
    feedback.push('Gerakan dalam teks berbeda. Pilih “' + actions[want] + '”.');
  return feedback;
}
export function fromText(script: string) {
  const out: Scene[] = [];
  for (const row of script.split(/\n/)) {
    let chunk = '';
    const flush = () => {
      if (chunk) out.push(describe(chunk));
      chunk = '';
    };
    for (const token of row.trim().split(/\s+/u)) {
      if (!token) continue;
      if ([...token].length > 80) throw Error('Pisahkan kata yang lebih panjang dari 80 karakter.');
      if ((chunk + ' ' + token).length > 106 || chunk.split(' ').length >= 26) flush();
      chunk += (chunk ? ' ' : '') + token;
      if (chunk.length > 48 && /[.!?][”"]?$/.test(chunk)) flush();
    }
    flush();
  }
  if (!out.length || out.length > 1800) throw Error('Gunakan 1–1.800 adegan.');
  return out;
}
export function example(): Film {
  const shot = (text: string, props: Partial<Scene>) => describe(text, { seconds: 6, ...props });
  return {
    title: 'The Last Cup',
    genre: 'drama',
    format: 'youtube',
    style: 'auto',
    lead: { hair: 'bun', coat: 'rust', skin: 'honey' },
    other: { hair: 'silver', coat: 'teal', skin: 'umber' },
    scenes: [
      shot('At midnight, June would close her dad’s café for good.', {
        style: 'city',
        headline: 'The Last Cup',
        detail: 'DAWNWRITTEN   /   A SHORT STORY',
        mood: 'tense',
      }),
      shot('When he died, she inherited six tables, one machine and his debts.', {
        style: 'shop',
        headline: 'June’s',
        mood: 'tense',
      }),
      shot('She sold 32 cups on Monday, 14 on Tuesday. Just 1 today.', {
        values: [32, 14, 1],
        headline: 'MON   /   TUE   /   WED',
        mood: 'tense',
      }),
      shot('She kept his cup beside the till. Tonight, she finally let herself cry.', {
        style: 'acting',
        action: 'alone',
        mood: 'sad',
      }),
      shot('A hand touched her shoulder. Rosa, a nurse from across town.', { mood: 'still' }),
      shot('“My first night at the hospital, I couldn’t afford a cup.”', {
        style: 'product',
        headline: 'On the house',
        detail: '',
        mood: 'still',
      }),
      shot('“Your dad kept the lights on till my shift ended. Every night.”', {
        style: 'type',
        headline: 'Every night.',
        mood: 'light',
      }),
      shot('“Can you deliver to the hospital? Thirty of us start at midnight.”', {
        style: 'map',
        headline: 'June’s café',
        detail: 'City Hospital',
        mood: 'light',
      }),
      shot('June handed Rosa the first of thirty cups.', { mood: 'bright', action: 'give' }),
      shot('At midnight, she changed the sign. Open all night.', {
        style: 'shop',
        headline: 'OPEN ALL NIGHT',
        mood: 'bright',
      }),
    ],
  };
}
