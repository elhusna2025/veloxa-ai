import type { VisualBusinessContext } from '../content-business-context';
import type { AnimatedReelsStyle } from '../reels-style';

// Apply art direction to both the image and the optional image-to-video shot.
// Keep the subject, brand palette, negative space and claims from the actual brief.
const directions: Record<AnimatedReelsStyle, string> = {
  city: 'Render the actual business activity as a handcrafted miniature 3D scene. Use isometric depth, tactile materials and realistic contact shadows.',
  dawn: 'Cinematic storytelling. Warm dawn side light, atmospheric depth, subtle gentle movement and a filmic palette.',
  pop: 'Render a visibly stylized 3D animated scene with sculpted geometry, rounded forms, tactile materials, cinematic lighting and restrained bold color. Avoid photographic realism. Preserve the actual product shape from references.',
};
export function directReelsScene(style: AnimatedReelsStyle, index: number, direction: string) {
  const shots = [
    'Establish the setting with a wider three-quarter view',
    'Show the action from a closer side angle',
    'Emphasize a relevant detail from above',
    'Resolve with a clean close hero shot of the outcome',
  ];
  const cue = [
    directions[style],
    shots[index] + '. Preserve the brief, reference colors and clear text space.',
  ].join(' ');
  // A long model-supplied instruction still has to fit the image API contract.
  return (cue + ' ' + direction).slice(0, 1000);
}

// Only these local assets may be passed to the encoder. Concrete objects in the
// current beat take precedence over the topic, selected product and category.
const cues = {
  receipt: /nota|struk|invoice|receipt|faktur|tagihan/,
  cashier: /kasir|stok|checkout|inventory|penjualan|transaksi|pembayaran/,
  chart: /laba|margin|laporan|omzet|grafik|growth|profit|report|analitik/,
  coffee: /kopi|coffee|kedai|cafe|kafe|latte|espresso|minuman|teh|matcha/,
  meal: /makan\w*|restoran|kuliner|roti|kue|catering|katering|nasi|snack|food|bakery|menu|mie|mi|restaurant/,
  bottle: /skincare|serum|kosmetik|parfum|perawatan|sampo|beauty|sabun|lotion|kecantikan/,
  flower: /bunga|florist|buket|tanaman|flower|taman/,
  car: /bengkel|otomotif|kendaraan|mobil|car|motor|dealer|rental/,
  book: /buku|kelas|sekolah|pendidikan|belajar|siswa|guru|kursus|pelatihan|bimbel|school|course|book/,
  laptop: /aplikasi|software|digital|erp|laptop|komputer|website|platform|dashboard|teknologi/,
  house: /properti|rumah|perumahan|villa|hotel|penginapan|apartemen|interior|home|property/,
  calendar: /jadwal|reservasi|tanggal|agenda|booking|janji|daftar|calendar/,
  parcel: /paket|pengiriman|pengemasan|dikirim|ekspedisi|kurir|parcel|delivery|shipping/,
  pin: /lokasi|alamat|cabang|kunjungi|wisata|perjalanan|destinasi|travel|peta|rute/,
  bag: /toko|belanja|baju|tas|fashion|sepatu|pakaian|diskon|shop|shopping|butik|retail/,
  chat: /konsultasi|pesan|chat|hubungi|whatsapp|diskusi|kontak|tanya/,
  coin: /uang|rupiah|hemat|harga|anggaran|modal|biaya|diskon|keuangan|budget|money/,
  check: /selesai|berhasil|sukses|siap|mudah|coba|success/,
};
export type ReelsObject = keyof typeof cues;
export const reelsObjects = Object.keys(cues) as ReelsObject[];
const patterns = reelsObjects.map((key) => ({ key, match: new RegExp('^(?:' + cues[key].source + ')$') }));
function matchCue(text: string) {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return patterns.find(({ match }) => words.some((word) => match.test(word)))?.key;
}
export function planReelsObjects(
  scenes: { textOverlay: string; voiceover: string; visualDirection: string }[],
  business: VisualBusinessContext,
  style: AnimatedReelsStyle,
) {
  const subject =
    [
      business.topic,
      ...(business.offerings?.length === 1 ? [business.offerings[0].title] : []),
      business.category,
      business.description,
    ]
      .map((value) => value && matchCue(value))
      .find(Boolean) || undefined;
  const fallback: ReelsObject[] = [
    style === 'city' ? 'pin' : style === 'dawn' ? 'flower' : 'chat',
    'chat',
    'calendar',
    'check',
  ];
  let last: ReelsObject | undefined;
  return scenes.map((scene, i): ReelsObject => {
    const direct = matchCue(scene.textOverlay) ?? matchCue(scene.voiceover);
    const choice =
      direct ?? (i === 3 ? 'check' : (subject ?? matchCue(scene.visualDirection) ?? fallback[i]));
    last = choice === last && !direct ? fallback[i] : choice;
    return last;
  });
}
