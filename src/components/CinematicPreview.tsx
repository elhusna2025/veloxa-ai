'use client';
import { useState, useEffect, useRef, useMemo } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { formats, stamp, duration, type Cut, type Film } from '@/lib/cinematic/director';
import { player } from '@/lib/cinematic/frame';
import { sampleRate } from '@/lib/cinematic/music';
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
    [warning, setWarning] = useState(''),
    [preparing, setPreparing] = useState(false);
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
      setPreparing(false);
      const cut = locate(still);
      // Present a representative still when a cut is selected.
      draw(cut, still === cut.start ? cut.seconds * 0.56 : Math.max(0, still - cut.start));
      return;
    }
    const audio = context.current!;
    const originFrame = Math.round(origin.current * sampleRate);
    const finalFrame = total * sampleRate;
    const sounds = new Set<AudioBufferSourceNode>();
    const queued: AudioBuffer[] = [];
    const requestedAt = audio.currentTime;
    let preload = 4;
    setPreparing(true);
    let frame = 0,
      latest = -1;
    let begin: number | undefined;
    let next = originFrame,
      pending = false;
    const failed = () => {
      setPlaying(false);
      setWarning('Musik pratinjau tidak dapat dimuat. Coba putar kembali.');
    };
    let worker: Worker;
    try {
      worker = new Worker(new URL('../lib/cinematic/music.worker.ts', import.meta.url));
    } catch {
      failed();
      return;
    }
    worker.onerror = failed;
    function prepare() {
      if (pending || next >= finalFrame) return;
      pending = true;
      worker.postMessage({
        cuts: next === originFrame ? cuts : undefined,
        first: next,
        frames: Math.min(sampleRate * 2, finalFrame - next),
      });
    }
    worker.onmessage = ({
      data,
    }: MessageEvent<{
      first: number;
      left: Float32Array<ArrayBuffer>;
      right: Float32Array<ArrayBuffer>;
    }>) => {
      const { first, left, right } = data;
      const buffer = audio.createBuffer(2, left.length, sampleRate);
      buffer.copyToChannel(left, 0);
      buffer.copyToChannel(right, 1);
      queued.push(buffer);
      next = first + left.length;
      pending = false;
      // On a busy device wait for one more block before starting the clock.
      if (first === originFrame && audio.currentTime - requestedAt > 1) preload = 6;
      if (begin === undefined && next < Math.min(finalFrame, originFrame + preload * sampleRate)) {
        prepare();
        return;
      }
      const initial = begin === undefined;
      begin ??= audio.currentTime + 0.08;
      for (const block of queued) {
        const source = audio.createBufferSource();
        source.buffer = block;
        source.connect(audio.destination);
        sounds.add(source);
        source.onended = () => {
          sounds.delete(source);
          source.disconnect();
        };
        // Never skip notes if the device temporarily falls behind.
        const elapsed = (scheduled - originFrame) / sampleRate;
        if (begin + elapsed < audio.currentTime) begin = audio.currentTime + 0.04 - elapsed;
        source.start(begin + elapsed);
        scheduled += block.length;
      }
      queued.length = 0;
      if (initial) {
        setPreparing(false);
        tick();
      }
    };
    let scheduled = originFrame;
    function tick() {
      if (begin === undefined) return;
      const time = Math.min(
        scheduled / sampleRate,
        originFrame / sampleRate + Math.max(0, audio.currentTime - begin),
      );
      if (time >= total) {
        setPlaying(false);
        setPosition(0);
        return;
      }
      if (next / sampleRate < time + preload + 2) prepare();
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
    prepare();
    return () => {
      worker.terminate();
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
      setWarning('');
      context.current ??= new AudioContext({ sampleRate });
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
      {preparing && (
        <p role="status" className="text-sm text-neutral-600">
          Menyiapkan musik…
        </p>
      )}
      {warning && <p role="alert">{warning}</p>}
    </div>
  );
}
