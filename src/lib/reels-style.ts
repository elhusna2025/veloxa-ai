export const animatedReelsStyles = ['city', 'dawn', 'pop'] as const;
export type AnimatedReelsStyle = (typeof animatedReelsStyles)[number];
export type ReelsStyle = 'classic' | AnimatedReelsStyle;
export const reelsStyles = {
  classic: { label: 'Langsung', description: 'Mulai dari adegan pertama tanpa animasi pembuka.' },
  city: {
    label: 'Kota Mini',
    description: 'Ikuti rute di kota mini, lalu masuk ke adegan dengan warna segar dan gerak dinamis.',
  },
  dawn: {
    label: 'Fajar Sinematik',
    description: 'Matahari terbit di balik gunung, diikuti adegan bercahaya hangat dengan gerak lembut.',
  },
  pop: {
    label: 'Pop 3D',
    description: 'Tas belanja dan ikon 3D melompat, lalu berganti ke adegan cerah dengan ritme cepat.',
  },
} as const;
