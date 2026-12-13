import { describe, example, type Film, type Scene } from './director';
export const cafeDefaults = { price: 25, cost: 10, fixed: 600, cups: 50 };
export const cafeLabels = {
  price: 'Harga jual per cangkir',
  cost: 'Biaya per cangkir',
  fixed: 'Biaya tetap per hari',
  cups: 'Penjualan harian (cangkir)',
};
export function simulate(data: typeof cafeDefaults) {
  if (!Object.values(data).every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 10000) || !data.price)
    throw Error('Gunakan bilangan bulat 0–10.000 dan harga positif.');
  const { price, cost, fixed, cups } = data;
  const margin = price - cost,
    revenue = cups * price,
    expense = cups * cost + fixed;
  return {
    margin,
    revenue,
    expense,
    net: revenue - expense,
    threshold: margin > 0 ? Math.ceil(fixed / margin) : null,
  };
}
export function cafeFilm(data: typeof cafeDefaults, format: Film['format']): Film {
  const { net, revenue, expense, margin, threshold } = simulate(data);
  const money = (k: number) => 'Rp' + (k * 1000).toLocaleString('id-ID');
  const shot = (text: string, scene: Partial<Scene>) => describe(text, { seconds: 7, ...scene });
  const title = 'Berapa cangkir agar impas?';
  return {
    ...example(),
    title,
    format,
    genre: 'business',
    scenes: [
      shot('Kedai ini menjual ' + data.cups + ' cangkir sehari. Cukup untuk membayar semua biaya?', {
        style: 'shop',
        headline: 'Kedai Pagi',
        mood: 'light',
      }),
      shot('Harga jual ' + money(data.price) + '. Bahan dan kemasan ' + money(data.cost) + ' per cangkir.', {
        style: 'product',
        headline: money(data.price),
        prop: 'cup',
        mood: 'still',
      }),
      shot('Sewa, gaji dan biaya tetap lain menghabiskan ' + money(data.fixed) + ' setiap hari.', {
        style: 'info',
        headline: 'RIBU RUPIAH / HARI',
        values: [data.fixed],
        mood: 'tense',
      }),
      shot(
        threshold === null
          ? 'Setiap penjualan tidak menyisakan uang untuk menutup biaya tetap.'
          : 'Setiap cangkir menyisakan ' +
              money(margin) +
              '. Butuh ' +
              threshold +
              ' cangkir sehari untuk menutup biaya tetap.',
        {
          style: 'board',
          headline: threshold === null ? 'Periksa harga jual' : money(data.fixed) + ' ÷ ' + money(margin),
          mood: 'still',
        },
      ),
      shot(
        'Omzet ' +
          money(revenue) +
          '. Total biaya ' +
          money(expense) +
          '. ' +
          (net > 0 ? 'Laba ' : net < 0 ? 'Rugi ' : 'Impas ') +
          money(Math.abs(net)) +
          ' per hari sebelum pajak.',
        {
          style: 'graph',
          values: [revenue, expense],
          headline: 'OMZET    /    BIAYA',
          detail: 'SIMULASI DALAM RIBU RUPIAH',
          mood: net > 0 ? 'bright' : 'tense',
        },
      ),
    ],
  };
}
