export const animatedReelsStyles = ['city', 'dawn', 'pop'] as const;
export type AnimatedReelsStyle = (typeof animatedReelsStyles)[number];
export type ReelsStyle = 'classic' | AnimatedReelsStyle;
export const reelsStyles = {
  classic: { label: 'Langsung', description: 'Gunakan visual bisnis tanpa animasi objek.' },
  city: {
    label: 'Kota Mini',
    description: 'Jalan kota dan objek 3D bergerak mengikuti cerita di empat adegan.',
  },
  dawn: {
    label: 'Fajar Sinematik',
    description: 'Cahaya fajar dan gerak lembut mengiringi setiap adegan.',
  },
  pop: {
    label: 'Pop 3D',
    description: 'Objek 3D muncul sesuai topik dengan latar warna-warni.',
  },
} as const;

export const reelsMusicOptions = ['auto', 'none', 'pop', 'funk', 'electro', 'cinematic'] as const;
export type ReelsMusic = (typeof reelsMusicOptions)[number];
export const musicByStyle = { classic: 'none', city: 'pop', dawn: 'funk', pop: 'electro' } as const;
export function resolveReelsMusic(style: ReelsStyle, music: ReelsMusic = 'auto') {
  return music === 'auto' ? musicByStyle[style] : music;
}
