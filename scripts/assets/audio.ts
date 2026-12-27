/**
 * Builds public/assets/audio from the CC0 originals in .cache/assets.
 *
 *   node scripts/assets/audio.ts
 *
 * ffmpeg only decodes, encodes and measures; slicing, looping, layering and synthesis happen here
 * so that the result is the same on every run.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { format, resolveConfig } from 'prettier';

const CACHE = '.cache/assets';
const OUT = 'public/assets/audio';
const RATE = 44100;
/** Periodic audio kept on both sides of a loop, so encoder delay cannot open the seam. */
const PAD = Math.round(0.1 * RATE);
const PARALLEL = 4;

type Audio = Float32Array[];

// ---------------------------------------------------------------------------------------------
// ffmpeg

let running = 0;
const waiting: (() => void)[] = [];

async function ffmpeg(args: string[], input?: Buffer): Promise<{ out: Buffer; log: string }> {
  if (running >= PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn('ffmpeg', ['-hide_banner', '-nostats', ...args]);
      const out: Buffer[] = [];
      let log = '';
      child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
      child.stderr.on('data', (chunk: Buffer) => (log += chunk.toString()));
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve({ out: Buffer.concat(out), log });
        else reject(new Error(`ffmpeg ${args.join(' ')}\n${log.slice(-800)}`));
      });
      child.stdin.on('error', reject);
      child.stdin.end(input);
    });
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

async function decode(path: string, channels: number): Promise<Audio> {
  const { out } = await ffmpeg([
    ...['-i', path, '-ac', String(channels), '-ar', String(RATE)],
    ...['-f', 'f32le', 'pipe:1'],
  ]);
  const raw = new Float32Array(out.buffer, out.byteOffset, out.length / 4);
  return Array.from({ length: channels }, (_, c) =>
    Float32Array.from({ length: raw.length / channels }, (__, i) => raw[i * channels + c] ?? 0),
  );
}

function interleave(audio: Audio): Buffer {
  const channels = audio.length;
  const raw = new Float32Array((audio[0]?.length ?? 0) * channels);
  audio.forEach((data, c) => data.forEach((v, i) => (raw[i * channels + c] = v)));
  return Buffer.from(raw.buffer);
}

const pcmInput = (channels: number) => [
  ...['-f', 'f32le', '-ar', String(RATE), '-ac', String(channels)],
  ...['-i', 'pipe:0'],
];

/** Integrated loudness and true peak as ffmpeg's EBU R128 meter reports them. */
async function meter(audio: Audio): Promise<{ lufs: number; peak: number }> {
  const { log } = await ffmpeg(
    [...pcmInput(audio.length), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    interleave(audio),
  );
  const summary = log.slice(log.lastIndexOf('Summary:'));
  return {
    lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1] ?? NaN),
    peak: Number(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(summary)?.[1] ?? NaN),
  };
}

// ---------------------------------------------------------------------------------------------
// Signal tools

const toGain = (db: number) => 10 ** (db / 20);
const toDb = (value: number) => 20 * Math.log10(value + 1e-12);
const samples = (seconds: number) => Math.round(seconds * RATE);
const at = (data: Float32Array, i: number) => data[i] ?? 0;
const peakOf = (audio: Audio) =>
  audio.reduce((top, data) => data.reduce((p, v) => Math.max(p, Math.abs(v)), top), 0);
const scale = (audio: Audio, gain: number): Audio => audio.map((d) => d.map((v) => v * gain));

function biquad(
  data: Float32Array,
  type: 'low' | 'high' | 'shelf' | 'band',
  frequency: number | ((t: number) => number),
  q = 0.707,
): Float32Array {
  const out = new Float32Array(data.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  let c = [1, 0, 0, 0, 0];
  const design = (f: number) => {
    const w = (2 * Math.PI * f) / RATE;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b: number[];
    let a: number[];
    if (type === 'shelf') {
      const A = toGain(2);
      const k = 2 * Math.sqrt(A) * alpha;
      b = [
        A * (A + 1 + (A - 1) * cos + k),
        -2 * A * (A - 1 + (A + 1) * cos),
        A * (A + 1 + (A - 1) * cos - k),
      ];
      a = [A + 1 - (A - 1) * cos + k, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - k];
    } else {
      if (type === 'low') b = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
      else if (type === 'high') b = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
      else b = [alpha, 0, -alpha];
      a = [1 + alpha, -2 * cos, 1 - alpha];
    }
    const a0 = a[0] ?? 1;
    c = [b[0] ?? 0, b[1] ?? 0, b[2] ?? 0, a[1] ?? 0, a[2] ?? 0].map((v) => v / a0);
  };
  if (typeof frequency === 'number') design(frequency);
  for (let i = 0; i < data.length; i++) {
    if (typeof frequency === 'function' && i % 32 === 0) design(frequency(i / data.length));
    const [b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0] = c;
    const x = at(data, i);
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

const lowpass = (d: Float32Array, f: number) => biquad(d, 'low', f);
const highpass = (d: Float32Array, f: number) => biquad(d, 'high', f);
/** Rough K-weighting, good enough to match sounds against each other. */
const weighted = (d: Float32Array) => biquad(highpass(d, 60), 'shelf', 1500);

function rms(data: Float32Array, from: number, to: number): number {
  let sum = 0;
  const end = Math.min(to, data.length);
  for (let i = from; i < end; i++) sum += at(data, i) ** 2;
  return Math.sqrt(sum / Math.max(1, to - from));
}

/** Loudest 200 ms of a short sound, in weighted dB. */
function loudness(data: Float32Array): number {
  const k = weighted(data);
  const size = samples(0.2);
  let top = 0;
  for (let i = 0; i === 0 || i + size <= k.length; i += samples(0.02))
    top = Math.max(top, rms(k, i, i + size));
  return toDb(top);
}

/** Look-ahead peak limiter; with `circular` the gain curve wraps round the loop point. */
function limit(audio: Audio, ceilingDb: number, circular = false): Audio {
  const ceiling = toGain(ceilingDb);
  if (peakOf(audio) <= ceiling) return audio;
  const n = audio[0]?.length ?? 0;
  const half = samples(0.004);
  const index = (i: number) => (circular ? (i + n) % n : Math.min(n - 1, Math.max(0, i)));
  const need = new Float32Array(n).fill(1);
  for (const data of audio)
    data.forEach(
      (v, i) => (need[i] = Math.min(at(need, i), ceiling / Math.max(Math.abs(v), 1e-9))),
    );
  const floor = new Float32Array(n).fill(1);
  need.forEach((g, i) => {
    if (g < 1)
      for (let j = i - half; j <= i + half; j++) floor[index(j)] = Math.min(at(floor, index(j)), g);
  });
  const gain = new Float32Array(n);
  let sum = 0;
  for (let j = -half; j <= half; j++) sum += at(floor, index(j));
  for (let i = 0; i < n; i++) {
    gain[i] = sum / (2 * half + 1);
    sum += at(floor, index(i + half + 1)) - at(floor, index(i - half));
  }
  return audio.map((data) => data.map((v, i) => v * at(gain, i)));
}

function fade(data: Float32Array, inSeconds: number, outSeconds: number): Float32Array {
  const a = Math.max(1, samples(inSeconds));
  const b = Math.max(1, samples(outSeconds));
  return data.map((v, i) => v * Math.min(1, i / a) * Math.min(1, (data.length - 1 - i) / b));
}

/** Drops the inaudible end of a sound, 48 dB under its peak. */
function trimTail(data: Float32Array): Float32Array {
  const audible = peakOf([data]) * toGain(-48);
  const end = data.findLastIndex((v) => Math.abs(v) > audible) + samples(0.05);
  return end >= data.length ? data : fade(data.slice(0, end), 0, 0.03);
}

const cut = (data: Float32Array, from: number, seconds: number) =>
  data.slice(samples(from), samples(from + seconds));

/** Resamples by `rate`: below 1 is lower and longer. */
function pitch(data: Float32Array, rate: number): Float32Array {
  return Float32Array.from({ length: Math.floor((data.length - 1) / rate) }, (_, i) => {
    const x = i * rate;
    const k = Math.floor(x);
    return at(data, k) + (at(data, k + 1) - at(data, k)) * (x - k);
  });
}

interface Layer {
  data: Float32Array;
  /** Peak level of the layer in dB before the mix is normalised. */
  level?: number;
  delay?: number;
}

function mix(layers: Layer[]): Float32Array {
  const length = Math.max(...layers.map((l) => l.data.length + samples(l.delay ?? 0)));
  const out = new Float32Array(length);
  for (const { data, level = 0, delay = 0 } of layers) {
    const gain = toGain(level) / Math.max(peakOf([data]), 1e-9);
    const offset = samples(delay);
    data.forEach((v, i) => (out[offset + i] = at(out, offset + i) + v * gain));
  }
  return out;
}

function noise(seconds: number, seed: number): Float32Array {
  let state = seed >>> 0;
  return Float32Array.from({ length: samples(seconds) }, () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  });
}

const shape = (data: Float32Array, envelope: (t: number) => number) =>
  data.map((v, i) => v * envelope(i / data.length));

/** Small diffuse tail: four damped combs, for the far away bell. */
function reverb(data: Float32Array, tail: number): Float32Array {
  const out = new Float32Array(data.length + samples(tail));
  for (const seconds of [0.0531, 0.0677, 0.0797, 0.0913]) {
    const size = samples(seconds);
    const line = new Float32Array(size);
    const feedback = 10 ** ((-3 * seconds) / tail);
    let damped = 0;
    for (let i = 0; i < out.length; i++) {
      const echo = at(line, i % size);
      damped += 0.45 * (echo - damped);
      line[i % size] = at(data, i) + damped * feedback;
      out[i] = at(out, i) + echo * 0.25;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Output

interface Written {
  file: string;
  seconds: number;
  kb: number;
  lufs: number;
  peak: number;
  short: number;
  lead: number;
  trail: number;
}

interface Loop {
  file: string;
  loopStart?: number;
  loopEnd?: number;
  gain: number;
}

const written: Written[] = [];
const origins: Record<string, string[]> = {};
const seams: Record<string, string | number>[] = [];

const downmix = (audio: Audio): Float32Array =>
  Float32Array.from(
    { length: audio[0]?.length ?? 0 },
    (_, i) => audio.reduce((sum, d) => sum + at(d, i), 0) / audio.length,
  );

async function encode(file: string, audio: Audio, kbps: number, ids: string[]): Promise<void> {
  const target = join(OUT, file);
  mkdirSync(dirname(target), { recursive: true });
  await ffmpeg(
    [
      ...pcmInput(audio.length),
      ...['-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-map_metadata', '-1'],
      ...['-fflags', '+bitexact', '-flags:a', '+bitexact', '-y', target],
    ],
    interleave(audio),
  );
  const decoded = await decode(target, audio.length);
  const { lufs, peak } = await meter(decoded);
  const sum = downmix(decoded);
  const audible = peakOf([sum]) * toGain(-40);
  const head = sum.findIndex((v) => Math.abs(v) > audible);
  const tail = sum.length - 1 - sum.findLastIndex((v) => Math.abs(v) > audible);
  written.push({
    file,
    seconds: (decoded[0]?.length ?? 0) / RATE,
    kb: statSync(target).size / 1024,
    lufs,
    peak,
    short: loudness(sum),
    lead: (head / RATE) * 1000,
    trail: (tail / RATE) * 1000,
  });
  origins[file] = ids;
}

/** Decodes a loop again and compares what surrounds loopStart with what surrounds loopEnd. */
async function checkSeam(file: string, input: Audio, start: number, end: number) {
  const decoded = await decode(join(OUT, file), input.length);
  const span = 2048;
  let error = 0;
  let signal = 0;
  let jump = 0;
  let usual = 0;
  let codec = 0;
  let original = 0;
  for (const [channel, data] of decoded.entries()) {
    const before = input[channel] ?? new Float32Array(0);
    for (let k = -span; k < span; k++) {
      error += (at(data, start + k) - at(data, end + k)) ** 2;
      signal += at(data, start + k) ** 2;
      // Coding noise far from the seam: the yardstick for the difference above.
      const middle = Math.floor((start + end) / 2) + k;
      codec += (at(data, middle) - at(before, middle)) ** 2;
      original += at(before, middle) ** 2;
    }
    jump = Math.max(jump, Math.abs(at(data, start) - at(data, end - 1)));
    const steps: number[] = [];
    for (let k = start - span; k < start + span; k++)
      steps.push(Math.abs(at(data, k + 1) - at(data, k)));
    steps.sort((a, b) => a - b);
    usual = Math.max(usual, steps[Math.floor(steps.length * 0.99)] ?? 0);
  }
  seams.push({
    file,
    'muestras tras loopEnd': (decoded[0]?.length ?? 0) - end,
    'diferencia dB': Number((10 * Math.log10(error / signal + 1e-12)).toFixed(1)),
    'ruido códec dB': Number((10 * Math.log10(codec / original + 1e-12)).toFixed(1)),
    'salto/p99': Number((jump / usual).toFixed(2)),
  });
}

/** Writes a seamless loop with its periodic padding and returns where to loop inside the file. */
async function encodeLoop(
  file: string,
  loop: Audio,
  kbps: number,
  gain: number,
  ids: string[],
): Promise<Loop> {
  const length = loop[0]?.length ?? 0;
  const padded = loop.map((data) => {
    const out = new Float32Array(length + PAD * 2);
    out.set(data.subarray(length - PAD), 0);
    out.set(data, PAD);
    out.set(data.subarray(0, PAD), PAD + length);
    return out;
  });
  await encode(file, padded, kbps, ids);
  await checkSeam(file, padded, PAD, PAD + length);
  const round = (n: number) => Number((n / RATE).toFixed(6));
  return { file, loopStart: round(PAD), loopEnd: round(PAD + length), gain };
}

const source = (id: string, ext = 'ogg') => `${CACHE}/${id}/${id}.${ext}`;
const mono = async (path: string) => (await decode(path, 1))[0] ?? new Float32Array(0);
const impact = (name: string, n: number) =>
  mono(`${CACHE}/kenney-impact-sounds/x/Audio/${name}_00${n}.ogg`);
const ui = (name: string) => mono(`${CACHE}/kenney-interface-sounds/x/Audio/${name}.ogg`);
const IMPACTS = 'kenney-impact-sounds';
const INTERFACE = 'kenney-interface-sounds';

// ---------------------------------------------------------------------------------------------
// Footsteps

interface Surface {
  id: string;
  longest: number;
}

const SURFACES: Record<string, Surface> = {
  grass: { id: 'step-grass-slow', longest: 0.42 },
  earth: { id: 'step-gravel', longest: 0.42 },
  mud: { id: 'step-mud', longest: 0.45 },
  stone: { id: 'step-stone', longest: 0.36 },
  wood: { id: 'step-wood-a', longest: 0.36 },
  water: { id: 'step-water', longest: 0.55 },
};

/** Finds isolated steps and keeps the six whose loudness is closest to the typical one. */
function sliceSteps(data: Float32Array, longest: number): Float32Array[] {
  const hop = samples(0.01);
  const levels = Array.from({ length: Math.floor(data.length / hop) }, (_, i) =>
    toDb(rms(data, i * hop, (i + 1) * hop)),
  );
  const sorted = [...levels].sort((a, b) => a - b);
  const quantile = (q: number) => sorted[Math.floor(q * (sorted.length - 1))] ?? -90;
  const threshold = Math.max(quantile(0.1) + 12, quantile(0.98) - 22);

  const events: [number, number][] = [];
  let start = -1;
  let quiet = 0;
  levels.forEach((level, i) => {
    if (level > threshold) {
      if (start < 0) start = i;
      quiet = 0;
    } else if (start >= 0 && ++quiet > 9) {
      events.push([start, i - quiet + 1]);
      start = -1;
    }
  });

  const found = events
    .filter(([a, b]) => b - a >= 12 && b - a <= 90)
    .map(([a, b]) => {
      const from = Math.max(0, a * hop - samples(0.012));
      const to = Math.min(data.length, b * hop + samples(0.06), from + samples(longest));
      const step = fade(highpass(data.slice(from, to), 55), 0.004, 0.09);
      return { from, step, level: loudness(step) };
    });
  const median = [...found].sort((a, b) => a.level - b.level)[Math.floor(found.length / 2)];
  if (!median || found.length < 6) throw new Error(`solo ${found.length} pasos aislados`);
  return found
    .sort((a, b) => Math.abs(a.level - median.level) - Math.abs(b.level - median.level))
    .slice(0, 6)
    .sort((a, b) => a.from - b.from)
    .map((f) => f.step);
}

/** Brings a short sound to a weighted loudness without letting its peak pass -3 dBFS. */
const level = (data: Float32Array, target: number) =>
  limit(scale([data], toGain(target - loudness(data))), -3)[0] ?? data;
const peakAt = (data: Float32Array, db: number) =>
  scale([data], toGain(db) / Math.max(peakOf([data]), 1e-9))[0] ?? data;

async function footsteps(): Promise<Record<string, string[]>> {
  const entries = await Promise.all(
    Object.entries(SURFACES).map(async ([surface, { id, longest }]) => {
      const steps = sliceSteps(await mono(source(id)), longest);
      const files = await Promise.all(
        steps.map(async (step, i) => {
          const file = `steps/${surface}-${i + 1}.mp3`;
          await encode(file, [level(step, -26)], 80, [id]);
          return file;
        }),
      );
      return [surface, files] as const;
    }),
  );
  return Object.fromEntries(entries);
}

// ---------------------------------------------------------------------------------------------
// Ambient beds

interface Bed {
  id: string;
  seconds: number;
  highpass: number;
  gain: number;
}

const BEDS: Record<string, Bed> = {
  river: { id: 'amb-river', seconds: 24, highpass: 45, gain: 0.6 },
  brook: { id: 'amb-brook', seconds: 22, highpass: 70, gain: 0.5 },
  wind: { id: 'amb-wind', seconds: 24, highpass: 60, gain: 0.45 },
  wind_trees: { id: 'amb-wind-trees', seconds: 26, highpass: 60, gain: 0.45 },
  forest: { id: 'amb-forest-b', seconds: 28, highpass: 90, gain: 0.5 },
  fire: { id: 'amb-fire-b', seconds: 22, highpass: 45, gain: 0.85 },
  rain: { id: 'amb-rain', seconds: 22, highpass: 70, gain: 0.5 },
};

const OVERLAP = 2.5;

/** Start times (s) of windows of `seconds`, steadiest first. */
function steadiest(data: Float32Array, seconds: number): number[] {
  const block = samples(0.5);
  const k = weighted(data);
  const levels = Array.from({ length: Math.floor(k.length / block) }, (_, i) =>
    toDb(rms(k, i * block, (i + 1) * block)),
  );
  const size = Math.ceil(seconds * 2);
  const scored: { start: number; score: number }[] = [];
  // The first and last seconds of a field recording usually carry handling noise.
  for (let i = 4; i + size <= levels.length - 4; i++) {
    const window = levels.slice(i, i + size);
    const mean = window.reduce((s, v) => s + v, 0) / size;
    const spread = Math.sqrt(window.reduce((s, v) => s + (v - mean) ** 2, 0) / size);
    scored.push({ start: i / 2, score: spread + 0.25 * (Math.max(...window) - mean) });
  }
  return scored.sort((a, b) => a.score - b.score).map((s) => s.start);
}

/** Equal-power cross-fade of what follows the loop into its first seconds. */
function seamless(data: Float32Array, start: number, seconds: number): Float32Array {
  const from = samples(start);
  const length = samples(seconds);
  const overlap = samples(OVERLAP);
  const loop = data.slice(from, from + length);
  for (let i = 0; i < overlap; i++) {
    const angle = ((i / overlap) * Math.PI) / 2;
    loop[i] = at(loop, i) * Math.sin(angle) + at(data, from + length + i) * Math.cos(angle);
  }
  return loop;
}

async function bed(name: string, spec: Bed): Promise<[string, Loop]> {
  const channels = await decode(source(spec.id), 2);
  const [left = new Float32Array(0), right = new Float32Array(0)] = channels.map((d) =>
    highpass(d, spec.highpass),
  );
  const needed = spec.seconds + OVERLAP;
  const starts = steadiest(left, needed);
  const first = starts[0] ?? 0;
  const isMono = left.every((v, i) => Math.abs(v - at(right, i)) < 1e-4);
  // A mono recording gets width from a second, unrelated stretch on the right channel.
  const second = isMono
    ? (starts.find((s) => Math.abs(s - first) >= needed) ??
      starts.find((s) => Math.abs(s - first) >= 8) ??
      first)
    : first;
  const loop = [seamless(left, first, spec.seconds), seamless(right, second, spec.seconds)];
  const { lufs } = await meter(loop);
  const ready = limit(scale(loop, toGain(-23 - lufs)), -3, true);
  console.log(`${name}: ventana en ${first} s${isMono ? ` y ${second} s` : ''}`);
  return [name, await encodeLoop(`beds/${name}.mp3`, ready, 128, spec.gain, [spec.id])];
}

// ---------------------------------------------------------------------------------------------
// Music

/** Bends the last samples so that the wrap back to the first one has no step. */
function declick(data: Float32Array): Float32Array {
  const n = data.length;
  const span = 256;
  const step = at(data, 0) - (2 * at(data, n - 1) - at(data, n - 2));
  return data.map((v, i) => (i < n - span ? v : v + step * ((i - n + span + 1) / span) ** 2));
}

/** The three loop tracks are exact loops as delivered, so they are kept whole. */
async function music(name: string, gain: number): Promise<[string, Loop]> {
  const id = `music-${name}`;
  const loops = name !== 'victory';
  const file = {
    title: 'loop_the_bards_tale.wav',
    explore: 'loop_minstrel_dance_0.wav',
    inn: 'loop_the_old_tower_inn.wav',
    victory: 'victory.mp3',
  }[name];
  let audio = await decode(`${CACHE}/${id}/${file}`, 2);
  audio = audio.map(loops ? declick : (d) => fade(d, 0.01, 1.5));
  // The jingle is delivered with seconds of silence after its last note.
  if (!loops) {
    const end = trimTail(downmix(audio)).length;
    audio = audio.map((d) => fade(d.slice(0, end), 0, 0.03));
  }
  const { lufs } = await meter(audio);
  audio = limit(scale(audio, toGain(-18 - lufs)), -2.5, loops);
  const out = `music/${name}.mp3`;
  if (loops) return [name, await encodeLoop(out, audio, 112, gain, [id])];
  await encode(out, audio, 112, [id]);
  return [name, { file: out, gain }];
}

// ---------------------------------------------------------------------------------------------
// One-shots

interface Shot {
  data: Float32Array;
  ids: string[];
}

const three = [0, 1, 2];

/** Cloth and paper: band-limited noise broken into irregular grains. */
function rustle(seconds: number, seed: number, low: number, high: number): Float32Array {
  const grains = lowpass(lowpass(noise(seconds, seed + 50), 28), 28);
  const top = Math.max(peakOf([grains]), 1e-9);
  const band = lowpass(highpass(noise(seconds, seed), low), high);
  return band.map((v, i) => v * (0.25 + (0.75 * Math.abs(at(grains, i))) / top));
}

async function oneShots(): Promise<Record<string, Shot[]>> {
  const barn = await mono(source('amb-door-barn'));
  const creak = await mono(source('amb-door-creak'));
  const anvilA = await mono(source('amb-anvil-a'));
  const anvilB = await mono(source('amb-anvil-b'));
  const church = await mono(source('amb-bell'));
  const gravel = await mono(source('step-gravel'));
  const door = (data: Float32Array, from: number, seconds: number, ids: string[]) => ({
    data: level(fade(highpass(cut(data, from, seconds), 55), 0.01, 0.25), -20),
    ids,
  });
  const anvil = (data: Float32Array, from: number, id: string) => ({
    data: level(fade(highpass(cut(data, from - 0.008, 0.75), 120), 0.002, 0.2), -18),
    ids: [id],
  });

  const toll = fade(lowpass(cut(church, 9.3, 0.95), 2600), 0.004, 0.35);
  const bell = fade(lowpass(reverb(toll, 3.2), 1800), 0.004, 1);

  const stoneHeavy = await Promise.all(
    three.map(async (i) => ({
      data: level(
        fade(
          mix([
            { data: pitch(await impact('impactMining', i), 0.55 + i * 0.04) },
            { data: pitch(await impact('impactSoft_heavy', i), 0.75), level: -2 },
            {
              data: fade(lowpass(pitch(cut(gravel, 3.04 + i * 0.05, 0.3), 0.6), 2200), 0.01, 0.3),
              level: -14,
              delay: 0.06,
            },
          ]),
          0.002,
          0.25,
        ),
        -17,
      ),
      ids: [IMPACTS, 'step-gravel'],
    })),
  );
  const stoneLight = await Promise.all(
    three.map(async (i) => ({
      data: level(
        fade(cut(pitch(await impact('impactMining', i + 2), 1.15), 0, 0.45), 0.002, 0.15),
        -22,
      ),
      ids: [IMPACTS],
    })),
  );
  const grind = [0, 1].map((i) => {
    const scrape = lowpass(pitch(cut(gravel, i ? 8.38 : 6.54, 0.75), 0.32), 1100);
    const rumble = lowpass(lowpass(noise(2.2, 11 + i), 130), 130);
    const wobble = lowpass(noise(2.2, 17 + i), 9);
    const top = Math.max(peakOf([wobble]), 1e-9);
    const moving = rumble.map((v, k) => v * (0.5 + Math.abs(at(wobble, k)) / top));
    return {
      data: level(
        fade(mix([{ data: moving }, { data: highpass(scrape, 60), level: -5 }]), 0.25, 0.6),
        -20,
      ),
      ids: ['step-gravel'],
    };
  });

  const swing = three.map((i) => ({
    data: level(
      shape(
        biquad(
          noise(0.3 + i * 0.03, 21 + i),
          'band',
          (t) => 500 + (1900 + i * 350) * Math.sin(Math.PI * t) ** 2,
          2.2,
        ),
        (t) => Math.sin(Math.PI * t ** (0.8 + i * 0.1)) ** 3,
      ),
      -23,
    ),
    ids: [],
  }));

  const struck = (layers: (i: number) => Promise<Layer[]>, target: number, seconds: number) =>
    Promise.all(
      three.map(async (i) => ({
        data: level(fade(mix(await layers(i)).slice(0, samples(seconds)), 0.001, 0.12), target),
        ids: [IMPACTS],
      })),
    );
  const swordStone = await struck(
    async (i) => [
      { data: pitch(await impact('impactMetal_medium', i), 1.18) },
      { data: pitch(await impact('impactMining', i + 1), 1.3), level: -5 },
    ],
    -20,
    0.55,
  );
  const block = await struck(
    async (i) => [
      { data: await impact('impactMetal_heavy', i) },
      { data: await impact('impactWood_heavy', i), level: -4 },
    ],
    -18,
    0.6,
  );
  const body = await struck(
    async (i) => [
      { data: await impact('impactPunch_heavy', i) },
      { data: await impact('impactSoft_heavy', i), level: -5 },
    ],
    -20,
    0.45,
  );

  const roll = await Promise.all(
    [0, 1].map(async (i) => ({
      data: level(
        fade(
          mix([
            {
              data: shape(rustle(0.55, 31 + i, 250, 2600), (t) => Math.sin(Math.PI * t) ** 1.5),
              level: -6,
            },
            { data: await impact('impactSoft_medium', i), delay: 0.2 + i * 0.04 },
          ]),
          0.005,
          0.12,
        ),
        -25,
      ),
      ids: [IMPACTS],
    })),
  );

  const pickup = {
    data: level(
      mix([
        { data: shape(rustle(0.18, 41, 700, 5000), (t) => (1 - t) ** 2), level: -10 },
        { data: await ui('drop_002'), delay: 0.04 },
      ]),
      -25,
    ),
    ids: [INTERFACE],
  };
  const bites = await Promise.all(
    three.map(async (i) => ({
      data: fade(cut(pitch(await impact('footstep_snow', i), 1.35), 0, 0.17), 0.003, 0.05),
      level: -i * 2,
      delay: i * 0.27,
    })),
  );
  const eat = { data: level(lowpass(mix(bites), 5000), -25), ids: [IMPACTS] };
  const page = {
    data: level(
      shape(rustle(0.5, 51, 1200, 7500), (t) =>
        t < 0.6
          ? 0.5 * Math.sin((Math.PI * t) / 0.6) ** 2 + 0.1 * Math.min(1, t * 20)
          : Math.sin((Math.PI * (t - 0.6)) / 0.4) ** 0.8,
      ),
      -27,
    ),
    ids: [],
  };
  const inscription = {
    data: level(
      mix(
        [0, 1, 2].map((i) => ({
          data: shape(rustle(0.34, 61 + i, 900, 4200), (t) => Math.sin(Math.PI * t) ** 1.3),
          level: -i,
          delay: i * 0.36,
        })),
      ),
      -26,
    ),
    ids: [],
  };

  const chime = await impact('impactBell_heavy', 3);
  const objective = {
    data: level(
      fade(
        mix([
          { data: chime },
          { data: pitch(chime, 1.25), level: -2, delay: 0.16 },
          { data: pitch(chime, 1.5), level: -2, delay: 0.32 },
        ]),
        0.002,
        0.3,
      ),
      -19,
    ),
    ids: [IMPACTS],
  };

  const interfaceShot = async (name: string, db: number) => [
    { data: peakAt(fade(await ui(name), 0.001, 0.008), db), ids: [INTERFACE] },
  ];

  return {
    door_open: [door(barn, 3.32, 1.7, ['amb-door-barn']), door(creak, 0, 1.36, ['amb-door-creak'])],
    door_close: [
      door(barn, 14.1, 1.3, ['amb-door-barn']),
      door(barn, 34.4, 1.3, ['amb-door-barn']),
    ],
    anvil: [
      anvil(anvilA, 4.95, 'amb-anvil-a'),
      anvil(anvilA, 7.07, 'amb-anvil-a'),
      anvil(anvilB, 4.3, 'amb-anvil-b'),
    ],
    bell_distant: [{ data: level(bell, -24), ids: ['amb-bell'] }],
    stone_heavy: stoneHeavy,
    stone_light: stoneLight,
    stone_grind: grind,
    sword_swing: swing,
    sword_stone: swordStone,
    block,
    body_hit: body,
    roll,
    pickup: [pickup],
    eat: [eat],
    page: [page],
    ui_hover: await interfaceShot('click_001', -16),
    ui_confirm: await interfaceShot('confirmation_001', -9),
    ui_back: await interfaceShot('back_002', -10),
    inscription: [inscription],
    objective: [objective],
  };
}

async function shots(): Promise<Record<string, string[]>> {
  const entries = await Promise.all(
    Object.entries(await oneShots()).map(async ([name, variants]) => {
      const files = await Promise.all(
        variants.map(async ({ data, ids }, i) => {
          const file = `shots/${name}-${i + 1}.mp3`;
          await encode(file, [trimTail(data)], 80, ids);
          return file;
        }),
      );
      return [name, files] as const;
    }),
  );
  return Object.fromEntries(entries);
}

// ---------------------------------------------------------------------------------------------

const began = Date.now();
rmSync(OUT, { recursive: true, force: true });

const steps = await footsteps();
const effects = await shots();
const beds: [string, Loop][] = [];
for (const [name, spec] of Object.entries(BEDS)) beds.push(await bed(name, spec));
const tracks = await Promise.all([
  music('title', 0.7),
  music('explore', 0.5),
  music('inn', 0.55),
  music('victory', 0.75),
]);

const sorted = Object.fromEntries(Object.entries(origins).sort(([a], [b]) => a.localeCompare(b)));
const manifest = {
  steps,
  beds: Object.fromEntries(beds),
  shots: effects,
  music: Object.fromEntries(tracks),
  sources: sorted,
};
const manifestPath = join(OUT, 'manifest.json');
writeFileSync(
  manifestPath,
  await format(JSON.stringify(manifest), {
    ...(await resolveConfig(manifestPath)),
    filepath: manifestPath,
  }),
);

written.sort((a, b) => a.file.localeCompare(b.file));
console.table(
  written.map((w) => ({
    archivo: w.file,
    s: Number(w.seconds.toFixed(2)),
    KB: Number(w.kb.toFixed(1)),
    LUFS: w.lufs < -69 ? null : w.lufs,
    K200: Number(w.short.toFixed(1)),
    pico: w.peak,
    inicio_ms: Math.round(w.lead),
    final_ms: Math.round(w.trail),
  })),
);
console.table(seams.sort((a, b) => String(a.file).localeCompare(String(b.file))));
const total = written.reduce((sum, w) => sum + w.kb, 0);
const took = ((Date.now() - began) / 1000).toFixed(1);
console.log(`${written.length} archivos, ${(total / 1024).toFixed(2)} MB, ${took} s`);
