import { useSyncExternalStore } from 'react';

/** Sounds and music, generated on the fly. Off until the visitor turns them on. */
export type Sfx =
  'step' | 'choose' | 'cast' | 'hit' | 'fail' | 'kindle' | 'letter' | 'hammer' | 'roar';

const STORAGE_KEY = 'sound';
const VOLUME = 0.05;

interface Effect {
  shape: OscillatorType;
  /** Frequency in Hz, seconds, and the frequency it slides to, if any. */
  notes: [number, number, number?][];
}

const EFFECTS: Record<Sfx, Effect> = {
  step: { shape: 'triangle', notes: [[392, 0.05]] },
  choose: {
    shape: 'triangle',
    notes: [
      [440, 0.05],
      [587, 0.09],
    ],
  },
  cast: { shape: 'sine', notes: [[220, 0.7, 1320]] },
  hit: {
    shape: 'triangle',
    notes: [
      [880, 0.06],
      [1175, 0.06],
      [1760, 0.16],
    ],
  },
  fail: {
    shape: 'triangle',
    notes: [
      [233, 0.14],
      [175, 0.26],
    ],
  },
  kindle: {
    shape: 'triangle',
    notes: [
      [147, 0.14],
      [220, 0.14],
      [294, 0.14],
      [440, 0.14],
      [587, 0.5],
    ],
  },
  letter: {
    shape: 'sine',
    notes: [
      [587, 0.16],
      [880, 0.16],
      [1175, 0.6],
    ],
  },
  hammer: {
    shape: 'square',
    notes: [
      [1480, 0.03],
      [990, 0.22, 940],
    ],
  },
  roar: { shape: 'sawtooth', notes: [[130, 1.5, 38]] },
};

function read(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

let enabled = read();
let context: AudioContext | null = null;
const listeners = new Set<() => void>();

export function setSound(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // The choice just will not survive a reload.
  }
  listeners.forEach((listener) => listener());
  if (on) {
    play('choose');
    beginMusic();
  } else {
    endMusic();
  }
}

export function play(name: Sfx) {
  if (!enabled) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    let at = context.currentTime;
    const { shape, notes } = EFFECTS[name];
    for (const [frequency, seconds, slide] of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = shape;
      oscillator.frequency.setValueAtTime(frequency, at);
      if (slide) oscillator.frequency.exponentialRampToValueAtTime(slide, at + seconds);
      gain.gain.setValueAtTime(VOLUME, at);
      gain.gain.linearRampToValueAtTime(0, at + seconds);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + seconds);
      at += seconds;
    }
  } catch {
    // No audio device or a blocked context: the game stays silent.
  }
}

// Notes of the tunes, in Hz.
const D3 = 146.83;
const F3 = 174.61;
const G3 = 196;
const A3 = 220;
const C4 = 261.63;
const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const G4 = 392;
const A4 = 440;
const C5 = 523.25;
const D5 = 587.33;
const __ = 0;

export interface Tune {
  /** One note per step, an eighth each; zero is silence. */
  melody: number[];
  /** One low note per bar, held. */
  bass: number[];
  /** Steps of each bar where the drum sounds. */
  drum: number[];
  /** Seconds each step takes. */
  step: number;
}
export type TuneId = 'valley' | 'dragon' | 'dawn';
export const BAR = 8;

export const TUNES: Record<TuneId, Tune> = {
  // The lullaby Marga used to sing: slow, on a lute.
  valley: {
    melody: [
      [D4, __, F4, G4, A4, __, __, __],
      [C5, __, A4, G4, F4, __, E4, __],
      [D4, __, F4, G4, A4, __, G4, F4],
      [E4, __, __, C4, D4, __, __, __],
      [A4, __, C5, D5, C5, __, A4, __],
      [G4, __, F4, G4, A4, __, __, __],
      [F4, __, E4, F4, G4, __, E4, C4],
      [D4, __, __, __, __, __, __, __],
    ].flat(),
    bass: [D3, F3, D3, A3, F3, C4 / 2, G3, D3],
    drum: [],
    step: 0.36,
  },
  // The same song, hunted.
  dragon: {
    melody: [
      [D4, D4, F4, D4, A4, D4, G4, F4],
      [D4, D4, F4, D4, C5, A4, G4, F4],
      [D4, D4, F4, D4, A4, D4, D5, C5],
      [A4, G4, F4, E4, D4, __, E4, F4],
    ].flat(),
    bass: [D3 / 2, D3 / 2, F3 / 2, A3 / 2],
    drum: [0, 3, 4, 6],
    step: 0.2,
  },
  dawn: {
    melody: [
      [D4, F4, A4, D5, A4, F4, A4, D5],
      [C4, E4, G4, C5, G4, E4, G4, C5],
      [F4, A4, C5, F4 * 2, C5, A4, C5, F4 * 2],
      [E4, G4, C5, D5, __, __, D5, __],
    ].flat(),
    bass: [D3, C4 / 2, F3, G3],
    drum: [0],
    step: 0.27,
  },
};

const MUSIC_VOLUME = 0.045;
/** How far ahead notes are queued, so a busy page does not make the music stutter. */
const LOOKAHEAD_SECONDS = 0.3;

let wanted: TuneId | null = null;
let music: { tune: TuneId; timer: ReturnType<typeof setInterval>; out: GainNode } | null = null;

/** A plucked string: sharp attack, quick decay, a little brightness filtered off. */
function pluck(ctx: AudioContext, out: AudioNode, frequency: number, at: number, hold: number) {
  const oscillator = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  oscillator.type = 'sawtooth';
  oscillator.frequency.value = frequency;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(frequency * 5, at);
  filter.frequency.exponentialRampToValueAtTime(frequency * 1.2, at + hold);
  gain.gain.setValueAtTime(0.9, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + hold);
  oscillator.connect(filter).connect(gain).connect(out);
  oscillator.start(at);
  oscillator.stop(at + hold + 0.05);
}

/** A low thump whose pitch drops as it fades. */
function drum(ctx: AudioContext, out: AudioNode, at: number) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(110, at);
  oscillator.frequency.exponentialRampToValueAtTime(45, at + 0.18);
  gain.gain.setValueAtTime(1.4, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
  oscillator.connect(gain).connect(out);
  oscillator.start(at);
  oscillator.stop(at + 0.3);
}

function beginMusic() {
  if (!wanted || !enabled || music?.tune === wanted) return;
  endMusic();
  try {
    context ??= new AudioContext();
    const ctx = context;
    if (ctx.state === 'suspended') void ctx.resume();
    const out = ctx.createGain();
    out.gain.value = MUSIC_VOLUME;
    out.connect(ctx.destination);
    const tune = TUNES[wanted];
    let step = 0;
    let at = ctx.currentTime + 0.1;
    const queue = () => {
      while (at < ctx.currentTime + LOOKAHEAD_SECONDS) {
        const inBar = step % BAR;
        const note = tune.melody[step % tune.melody.length]!;
        if (note) pluck(ctx, out, note, at, 0.9);
        const bar = Math.floor(step / BAR) % tune.bass.length;
        if (inBar === 0) pluck(ctx, out, tune.bass[bar]!, at, tune.step * BAR);
        if (tune.drum.includes(inBar)) drum(ctx, out, at);
        step += 1;
        at += tune.step;
      }
    };
    queue();
    music = { tune: wanted, timer: setInterval(queue, 100), out };
  } catch {
    // No audio device or a blocked context: the tale goes on in silence.
  }
}

function endMusic() {
  if (!music) return;
  clearInterval(music.timer);
  const { out } = music;
  music = null;
  try {
    out.gain.setTargetAtTime(0, context!.currentTime, 0.2);
    setTimeout(() => out.disconnect(), 1200);
  } catch {
    // Already gone.
  }
}

/** The tune that goes with the scene. It is heard only if sound is on. */
export function setMusic(tune: TuneId | null) {
  wanted = tune;
  if (tune) beginMusic();
  else endMusic();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useSound(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribe, () => enabled), setSound];
}
