// Pin the profile on approval. Unversioned in-flight films keep their original
// dimensions, frame cadence and container parameters across retries.
export const filmProfiles = {
  classic: { width: 540, height: 960, outputWidth: 720, outputHeight: 1280, fps: 24 },
  kopiSore: { width: 1080, height: 1920, outputWidth: 1080, outputHeight: 1920, fps: 60 },
} as const;
export type FilmProfile = keyof typeof filmProfiles;

export function shortDimensions(profile: FilmProfile = 'classic') {
  const { outputWidth: width, outputHeight: height } = filmProfiles[profile];
  return { width, height };
}

// Shared shot vocabulary for the planner and the procedural actors.
// Keep locations, names, objects and captions specific to the user's story.
export const kopiSoreDirection = [
  'Open on a concrete action. Establish the relationship in a two-shot before cutting to a reaction.',
  'Let a glance lead the hand. Use a detail shot only when the prop reveals something new.',
  'Use a solo portrait for a change of emotion and a medium shot for a wave or exchange.',
  'For an offer with both actors, the lead holds out the prop while the partner reacts. Do not imply a completed handoff.',
  'Vary scale on adjacent shots. Hold the payoff on a readable expression. Avoid naming the camera in the captions.',
].join(' ');
