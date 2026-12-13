'use client';
import { useState, useEffect, useRef, useMemo } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { formats, stamp, duration, type Cut, type Film } from '@/lib/cinematic/director';
import { player } from '@/lib/cinematic/frame';
import { soundtrack } from '@/lib/cinematic/music';
export function CinematicPreview({
  film,
  cuts,
  selected,
  disabled,
}: {
  film: Film;
  cuts: Cut[];
  selected: number;
  disabled: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    context = useRef<AudioContext | null>(null);
  const [playing, setPlaying] = useState(false),
    [position, setPosition] = useState(cuts[selected].start),
    [warning, setWarning] = useState('');
  const [, w, h] = formats[film.format],
    total = duration(film);
  const origin = useRef(0);
  const still = playing ? null : position;
  const locate = useMemo(
    () => (s: number) => cuts.find((c) => s < c.start + c.seconds) ?? cuts[cuts.length - 1],
    [cuts],
  );
  useEffect(() => {
    setPlaying(false);
    setPosition(cuts[selected].start);
  }, [selected, cuts, disabled]);
  useEffect(
    () => () => {
      void context.current?.close();
    },
    [],
  );
  useEffect(() => {
    const canvas = ref.current!;
    const draw = player(canvas.getContext('2d', { alpha: false })!, film, cuts);
    if (still !== null) {
      const cut = locate(still);
      // Present a representative still when a cut is selected.
      draw(cut, still === cut.start ? cut.seconds * 0.56 : Math.max(0, still - cut.start));
      return;
    }
    const audio = context.current!,
      at = origin.current;
    let frame = 0,
      latest = -1;
    const begin = audio.currentTime + 0.12;
    const sounds: AudioBufferSourceNode[] = [];
    let next = locate(at).index;
    function tick() {
      const time = at + Math.max(0, audio.currentTime - begin);
      if (time >= total) {
        setPlaying(false);
        setPosition(0);
        return;
      }
      if (next < cuts.length && cuts[next].start < time + 1) {
        const clip = cuts[next],
          source = audio.createBufferSource();
        source.buffer = soundtrack(clip, cuts[next - 1], next === cuts.length - 1);
        source.connect(audio.destination);
        source.start(begin + Math.max(0, clip.start - at), Math.max(0, at - clip.start));
        sounds.push(source);
        next++;
        if (sounds.length > 3) sounds.shift()?.disconnect();
      }
      if (Math.floor(time * 24) !== latest) {
        latest = Math.floor(time * 24);
        const cut = locate(time);
        draw(cut, time - cut.start);
        setPosition(time);
      }
      frame = requestAnimationFrame(tick);
    }
    const hide = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', hide);
    tick();
    return () => {
      document.removeEventListener('visibilitychange', hide);
      cancelAnimationFrame(frame);
      sounds.forEach((s) => {
        s.stop();
        s.disconnect();
      });
    };
    // Playback uses the audio clock. Never restart the timeline on each animation frame.
  }, [film, cuts, locate, total, still]);
  async function toggle() {
    if (playing) {
      setPlaying(false);
      return;
    }
    try {
      context.current ??= new AudioContext();
      await context.current.resume();
      origin.current = position;
      setPlaying(true);
    } catch {
      setWarning('Suara pratinjau tidak tersedia di peramban ini.');
    }
  }
  return (
    <div className="min-w-0 space-y-3">
      <div className="overflow-hidden rounded-lg bg-[#0d1826]">
        <canvas
          ref={ref}
          aria-label={'Pratinjau ' + film.title}
          className="mx-auto block h-auto max-h-[52vh] w-full object-contain"
          width={w}
          height={h}
        />
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-label={playing ? 'Jeda film' : 'Putar film'}
          onClick={toggle}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#962450] text-white"
        >
          {playing ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-label="Kembali ke awal"
          className="grid h-11 w-11 shrink-0 place-items-center"
          onClick={() => {
            setPlaying(false);
            setPosition(0);
          }}
        >
          <RotateCcw size={18} />
        </button>
        <input
          type="range"
          min={0}
          max={total - 0.05}
          step={0.05}
          disabled={disabled}
          value={Math.min(total - 0.05, position)}
          aria-label="Waktu film"
          className="h-11 w-full min-w-0 accent-[#a92e5d]"
          onChange={(e) => {
            setPlaying(false);
            setPosition(Number(e.target.value));
          }}
        />
        <span className="whitespace-nowrap text-sm tabular-nums">
          {stamp(position)} / {stamp(total)}
        </span>
      </div>
      {warning && <p role="alert">{warning}</p>}
    </div>
  );
}
