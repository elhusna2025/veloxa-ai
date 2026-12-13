import type { AnimatedReelsStyle } from '../reels-style';

// Apply art direction to both the image and the optional image-to-video shot.
// Keep the subject, brand palette, negative space and claims from the actual brief.
const directions: Record<AnimatedReelsStyle, string> = {
  city: 'Fresh urban editorial photography. Crisp daylight, playful diagonal leading lines and lively everyday movement.',
  dawn: 'Cinematic storytelling. Warm dawn side light, atmospheric depth, subtle gentle movement and a filmic palette.',
  pop: 'Bright commercial photography. Rounded forms, playful color contrast, clean studio lighting, snappy action.',
};
export function directReelsScene(style: AnimatedReelsStyle, index: number, direction: string) {
  const shots = [
    'Establish the setting',
    'Show the action',
    'Emphasize a relevant detail',
    'Resolve with a calm hero shot',
  ];
  return [
    directions[style],
    shots[index] + '. Preserve the brief, reference colors and clear text space.',
    direction,
  ].join(' ');
}
