import { z } from 'zod';

export const dawnwrittenChannelId = 'UCHTF6shon-AlcxPVT6-xUVw';
export const filmStyles = { rain: 'Hujan malam', amber: 'Senja keemasan', blue: 'Fajar biru' };
export const filmStyleSchema = z.enum(['rain', 'amber', 'blue']);
export type FilmStyle = z.infer<typeof filmStyleSchema>;
export const shotSeconds = 6;
export const shotCount = 10;

const cast = z.strictObject({
  name: z.string().trim().min(1).max(36),
  hair: z.enum(['bun', 'curls', 'short', 'silver']),
  outfit: z.enum(['teal', 'plum', 'copper', 'blue']),
  skin: z.enum(['bronze', 'brown', 'peach']),
});
export const shotOptions = {
  actor: { lead: 'Utama', partner: 'Pendamping', both: 'Berdua' },
  place: { kitchen: 'Dapur', shop: 'Toko', window: 'Jendela kota', park: 'Taman' },
  camera: { portrait: 'Wajah', medium: 'Setengah badan', wide: 'Lebar', detail: 'Detail benda' },
  action: {
    notice: 'Menoleh',
    lift: 'Mengangkat benda',
    offer: 'Menyodorkan',
    embrace: 'Mendekap benda',
    wave: 'Melambaikan tangan',
    bow: 'Menunduk',
    rise: 'Mendongak',
  },
  mood: { worry: 'Cemas', grief: 'Menangis', hope: 'Berharap', joy: 'Bahagia', calm: 'Tenang' },
  prop: { letter: 'Surat', box: 'Kado', flower: 'Bunga', book: 'Buku', cup: 'Cangkir' },
};
const shot = z.strictObject({
  actor: z.enum(Object.keys(shotOptions.actor) as (keyof typeof shotOptions.actor)[]),
  place: z.enum(Object.keys(shotOptions.place) as (keyof typeof shotOptions.place)[]),
  camera: z.enum(Object.keys(shotOptions.camera) as (keyof typeof shotOptions.camera)[]),
  action: z.enum(Object.keys(shotOptions.action) as (keyof typeof shotOptions.action)[]),
  mood: z.enum(Object.keys(shotOptions.mood) as (keyof typeof shotOptions.mood)[]),
  prop: z.enum(Object.keys(shotOptions.prop) as (keyof typeof shotOptions.prop)[]),
  caption: z.string().trim().max(64),
});
export const filmPlanSchema = z.strictObject({
  title: z.string().trim().min(1).max(90),
  description: z.string().trim().min(1).max(1800),
  lead: cast,
  partner: cast,
  shots: z.array(shot).length(shotCount),
});
export type FilmPlan = z.infer<typeof filmPlanSchema>;
export type FilmShot = FilmPlan['shots'][number];
export function storyboard(plan: FilmPlan) {
  const { title, description, shots } = plan;
  return {
    filmPlan: plan,
    outline: { title, description, chapters: [] as string[] },
    shortFilm: {
      seconds: shotCount * shotSeconds,
      shots: shots.map((s, i) => ({
        at: i * shotSeconds,
        label:
          s.caption ||
          [shotOptions.actor[s.actor], shotOptions.action[s.action], shotOptions.prop[s.prop]].join(' · '),
      })),
    },
  };
}
