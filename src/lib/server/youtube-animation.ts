export type AnimationPack = { id: string; frames: number[] };

export function completeAnimation(pack: AnimationPack | null | undefined, counts?: number[]): pack is AnimationPack {
  return !!pack && /^[a-f0-9]{64}$/.test(pack.id) && Array.isArray(pack.frames)
    && pack.frames.length > 0 && pack.frames.length === counts?.reduce((sum, n) => sum + n, 0)
    && pack.frames.every(n => Number.isSafeInteger(n) && n > 1 && n <= 90 * 15);
}

export function animationName(pack: AnimationPack, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= pack.frames.length) throw new Error('Klip tidak tersedia.');
  return `animation-${pack.id}/${index}.mp4`;
}

export function documentaryName(index: number, version: 1 | 2 = 1) {
  if (!Number.isSafeInteger(index) || index < 0) throw new Error('Indeks visual tidak valid.');
  return `documentary-v${version}/${index}.mp4`;
}
