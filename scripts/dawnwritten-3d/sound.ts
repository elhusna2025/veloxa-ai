import { youtubeSpeechBounds } from '../../src/lib/server/youtube-speech-pacing';

const rate = 24000;
const sampleFrame = 960;
const tau = Math.PI * 2;
const harmony = {
  warm: [146.83, 220, 277.18, 329.63, 440],
  uncertain: [123.47, 185, 220, 293.66, 369.99],
  hopeful: [98, 146.83, 246.94, 329.63, 440],
  quiet: [],
};
export type Cue = {
  mood: keyof typeof harmony;
  rain?: boolean;
  expressive?: boolean;
  pause?: number;
  effects?: { at: number; type: 'bell' | 'sizzle' | 'engine' }[];
};

export function take(pcm: Buffer, cue: Cue) {
  if (!Object.hasOwn(harmony, cue.mood) || pcm.length % 2 || pcm.length > 90 * rate * 2)
    throw Error('Invalid mood or mono 24 kHz PCM16 recording');
  const bounds = youtubeSpeechBounds(pcm);
  if (!bounds) throw Error('No speech detected');
  const gap = cue.pause ?? .6;
  if (!Number.isFinite(gap) || gap < 0 || gap > 3) throw Error('Invalid pause');
  for (const fx of cue.effects ?? []) {
    if (!Number.isFinite(fx.at) || fx.at < 0 || fx.at >= 1 || !['bell','sizzle','engine'].includes(fx.type))
      throw Error('Invalid effect cue');
  }
  // Never resample, truncate breaths or pad to a target runtime.
  const samples = Math.max(pcm.length / 2, bounds.last + gap * rate);
  const frames = Math.ceil(samples / sampleFrame);
  if (frames > 2250) throw Error('Split the take at a sentence boundary');
  const voice = Buffer.alloc(frames * sampleFrame * 2);
  pcm.copy(voice);
  return { frames, voice, seconds: (bounds.last - bounds.first) / rate };
}

function envelope(t: number, length: number, fade: number) {
  return Math.max(0, Math.min(1, t / fade, (length - t) / fade));
}

// Damped partials with a slight detune, shared by the celesta and the shop bell.
function strike(hz: number, t: number, decay: number) {
  const a = tau * hz * t;
  return Math.min(1, t * 180) * Math.exp(-decay * t) *
    (.68 * Math.sin(a) + .22 * Math.sin(2.003 * a) + .1 * Math.sin(3.01 * a));
}

export function mix(voice: Buffer, cue: Cue, index: number) {
  const notes = harmony[cue.mood], length = voice.length / 2, duration = length / rate;
  const out = Buffer.alloc(voice.length);
  const rich = cue.expressive === true;
  const bell = cue.effects?.find(fx => fx.type === 'bell');
  const turn = bell ? bell.at * duration : undefined;
  const echo = new Float64Array(Math.round(.284 * rate));
  let seed = index + 7, rumble = 0, gain = .52;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const dry = voice.readInt16LE(2*i) / 32768;
    // 80ms lookahead with a slow release. Keep speech untouched.
    const ahead = voice.readInt16LE(2*Math.min(length-1, i+1920)) / 32768;
    gain += Math.abs(ahead) > .018 ? (.46-gain)*.004 : (1-gain)*.000067;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    rumble += .085 * (noise-rumble);
    let bed = cue.rain ? noise*.004 + rumble*.023 : 0;
    if (notes.length) {
      const beat = Math.floor(t / 1.72);
      for (let j = Math.max(0,beat-3); j <= beat; j++) {
        const hz = notes[[0,2,4,3,1,2,3,2][j%8]];
        bed += .054 * strike(hz, t - 1.72*j, .72);
      }
      bed += .018 * Math.sin(tau*notes[0]*t*.5) + .012 * Math.sin(tau*notes[1]*t);
    }
    if (rich) {
      // Leave space for the notification, then resolve from B minor into D.
      const delta = turn === undefined ? -Infinity : t - turn;
      const chord = delta > .25 && cue.mood === 'uncertain' ? harmony.warm : notes;
      const swell = Math.min(1, Math.abs(delta-.25)/1.1);
      let strings = 0;
      for (let k = 0; k < Math.min(4,chord.length); k++) {
        const a = tau*chord[k]*t + .042*Math.sin(tau*(4.7+k*.14)*t);
        strings += Math.sin(a) + .52*Math.sin(a*1.0024) + .24*Math.sin(2*a);
      }
      const bloom = (.008 + .006*Math.sin(Math.PI*t/duration)) * Math.min(1,t/1.3);
      const dryScore = bed*1.78 + strings*bloom;
      const reflected = echo[i%echo.length];
      echo[i%echo.length] = dryScore*.27 + reflected*.41;
      bed = (dryScore + reflected)*(.09+.91*swell);
    }
    let foley = 0;
    for (const fx of cue.effects ?? []) {
      const dt = t - fx.at*duration;
      if (dt < 0) continue;
      if (fx.type === 'bell') {
        foley += .068 * strike(739.99, dt, 4);
        if (dt > .16) foley += .063 * strike(987.77, dt-.16, 3);
      } else if (fx.type === 'sizzle') {
        foley += envelope(dt, 4.8, .45) * (noise-rumble) * (.016 + (noise>.985 ? .067 : 0));
      } else {
        const phase = tau * (58*dt + 7*dt*dt);
        foley += envelope(dt, 5, .8) * (.059*Math.sin(phase)+.029*Math.sin(phase*2)+.08*rumble);
      }
    }
    const env = envelope(t,duration,Math.min(.58,duration/4));
    const wet = (bed + foley*(rich ? 1.95 : 1)) * gain * env;
    // Reduce only the effects if the voice has used the available headroom.
    const room = Math.max(0,.87-Math.abs(dry));
    out.writeInt16LE(Math.round(32768 * (dry + Math.max(-room,Math.min(room,wet)))),2*i);
  }
  return out;
}
