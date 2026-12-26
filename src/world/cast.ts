import echoArt from '../art/echoes.txt?raw';
import peopleArt from '../art/people.txt?raw';
import type { CellLayer, Rgb } from '../engine/CellLayer';
import { glyphIndex } from '../engine/glyphs';
import { parseArt, type Drawing } from '../engine/sprite';
import { neurons } from '../lib/brain';
import { seeded } from '../lib/random';
import { heatColor } from './flames';
import { FAR } from './surface';
import { ground, smoothstep, type Spot } from './terrain';
import type { View } from './View';

const PEOPLE = parseArt(peopleArt);
const ECHOES = parseArt(echoArt);

export type Person = 'oswin' | 'ilse' | 'dorn' | 'bruna' | 'whelp';

const PALETTE: Record<Person, Record<string, Rgb>> = {
  oswin: {
    g: [0.78, 0.76, 0.72],
    s: [0.95, 0.76, 0.6],
    k: [0.62, 0.46, 0.34],
    b: [0.45, 0.32, 0.24],
  },
  ilse: { i: [0.66, 0.68, 0.95], s: [0.95, 0.84, 0.74] },
  dorn: {
    o: [0.86, 0.6, 0.34],
    s: [0.95, 0.72, 0.56],
    g: [0.94, 0.72, 0.36],
  },
  bruna: { r: [0.96, 0.45, 0.24], s: [0.92, 0.66, 0.5], k: [0.6, 0.44, 0.36] },
  whelp: { r: [0.98, 0.62, 0.3] },
};

/** Metres from the camera at which people are drawn as they are; further away they shrink. */
const NATURAL = 24;
const SMALLEST = 0.3;

/** Someone standing in the valley. They breathe: the drawing dips one row now and then. */
export function drawPerson(layer: CellLayer, view: View, who: Person, [x, z]: Spot, time: number) {
  const foot = view.project(x, ground(x, z), z);
  if (!foot) return;
  const scale = Math.min(1, NATURAL / (foot.depth * FAR));
  if (scale < SMALLEST) return;
  const drawing: Drawing = PEOPLE[who]!;
  const [width, height] = [
    Math.max(1, Math.round(drawing.width * scale)),
    Math.max(1, Math.round(drawing.height * scale)),
  ];
  const nod = scale === 1 && Math.sin(time * 1.4 + x) > 0.86 ? 1 : 0;
  const [left, top] = [Math.round(foot.col - width / 2), Math.round(foot.row) - height + 1];
  const style = { depth: Math.max(0.001, foot.depth - 0.004), paper: 0 };
  for (let row = 0; row < height; row++) {
    const y = Math.floor((row + 0.5) / scale);
    // Only the upper half moves, so the feet stay on the ground.
    const dip = row < height / 2 ? nod : 0;
    for (let col = 0; col < width; col++) {
      const at = Math.floor((col + 0.5) / scale);
      const color = PALETTE[who][drawing.tint[y]?.[at] ?? ' '];
      if (!color) continue;
      layer.put(left + col, top + row + dip, glyphIndex(drawing.rows[y]![at]!), color, style);
    }
  }
}

/** A thread of light over the place the story leads to, seen from anywhere in the valley. */
export function drawBeam(
  layer: CellLayer,
  view: View,
  [x, z]: Spot,
  time: number,
  strength: number,
) {
  const floor = ground(x, z);
  for (let i = 0; i < 46; i++) {
    const climb = (i * 0.9 + time * 3.2) % 41;
    const at = view.project(x, floor + 1 + climb, z);
    if (!at) return;
    // Close by, the beam would stand between the camera and what it points at.
    const fade = strength * (1 - climb / 41) * smoothstep(14, 34, at.depth * FAR);
    if (fade < 0.06) continue;
    const sway = Math.sin(climb * 0.5 - time * 2) * 0.5 * at.colsPerMetre;
    layer.char(
      Math.round(at.col + sway),
      Math.round(at.row),
      i % 3 === 0 ? '*' : i % 3 === 1 ? '|' : ':',
      [1 * fade, 0.84 * fade, 0.45 * fade],
      { depth: at.depth, glow: fade, paper: 1 },
    );
  }
}

interface Mote {
  glyph: number;
  /** Place in the finished drawing, from its middle. */
  tx: number;
  ty: number;
  /** Its own path while it does not remember what it was. */
  angle: number;
  radius: number;
  speed: number;
  /** How much has to be remembered before it finds its place. */
  order: number;
  drift: number;
}

export type EchoId = 'bird' | 'snow' | 'lullaby';

const LOST: Rgb = [0.55, 0.74, 1];
const FOUND: Record<EchoId, Rgb> = {
  bird: [1, 0.86, 0.6],
  snow: [0.88, 0.96, 1],
  lullaby: [1, 0.82, 0.42],
};
/** Seconds the echo stays whole before it goes. */
const FAREWELL = 2.4;

const NIGHT: Rgb = [0.05, 0.06, 0.14];

/** The night gathers behind something, so that it can be read against the world. */
function gatherNight(
  layer: CellLayer,
  col: number,
  row: number,
  depth: number,
  wide: number,
  tall: number,
) {
  for (let y = -Math.ceil(tall); y <= tall; y++) {
    for (let x = -Math.ceil(wide); x <= wide; x++) {
      const from = Math.hypot(x / wide, y / tall);
      // The edge frays, or it would look cut out with scissors.
      if (from > 0.72 + ((x * 7 + y * 13) & 7) * 0.035) continue;
      const paper = 0.1 + 0.6 * from ** 3;
      layer.char(Math.round(col) + x, Math.round(row) + y, ' ', NIGHT, { depth, paper });
    }
  }
}

/** An echo: a cloud of letters that sorts itself into what it used to be. */
export class Echo {
  private motes: Mote[] = [];
  private id: EchoId | null = null;
  private clarity = 0;
  private shown = 0;
  private freed = -1;
  private struck = 0;

  show(id: EchoId | null) {
    if (id === this.id) return;
    this.id = id;
    this.clarity = 0;
    this.shown = 0;
    this.freed = -1;
    if (!id) return;
    const drawing = ECHOES[id]!;
    const random = seeded(id.length * 31);
    this.motes = drawing.rows.flatMap((row, y) =>
      [...row].flatMap((char, x) =>
        char === ' '
          ? []
          : {
              glyph: glyphIndex(char),
              tx: x - drawing.width / 2,
              ty: y - drawing.height / 2,
              angle: random() * Math.PI * 2,
              radius: 0.35 + random() * 0.75,
              speed: 0.4 + random() * 0.9,
              order: random() * 0.75,
              drift: random(),
            },
      ),
    );
  }

  /** `clarity` is how much it remembers, 0–1. */
  hit(clarity: number) {
    this.clarity = Math.min(1, clarity);
    this.struck = 1;
    if (this.clarity >= 1 && this.freed < 0) this.freed = 0;
  }

  draw(layer: CellLayer, col: number, row: number, depth: number, time: number, dt: number) {
    if (!this.id) return;
    this.shown += (this.clarity - this.shown) * (1 - Math.exp(-dt * 3.2));
    this.struck = Math.max(0, this.struck - dt * 2.2);
    if (this.freed >= 0) this.freed += dt;
    const leaving = Math.max(0, this.freed - FAREWELL);
    const reach = Math.min(26, layer.cols * 0.3);
    const night = reach * 1.15 * (1 - smoothstep(0, 2, leaving));
    gatherNight(layer, col, row, depth + 0.0005, night, night * 0.44);
    const scramble = Math.floor(time * 7);
    for (const [i, mote] of this.motes.entries()) {
      const home = smoothstep(mote.order, mote.order + 0.25, this.shown);
      const angle = mote.angle + time * mote.speed * 0.8;
      const wide = reach * mote.radius * (1 + this.struck * 0.5);
      const [wx, wy] = [Math.cos(angle) * wide, Math.sin(angle * 1.3) * wide * 0.36];
      let x = wx + (mote.tx - wx) * home + this.struck * Math.sin(time * 40 + i) * 1.2;
      let y = wy + (mote.ty - wy) * home;
      if (leaving > 0) {
        if (this.id === 'bird') {
          x += leaving ** 2 * (16 + mote.drift * 8);
          y -= leaving ** 2 * 7 + Math.sin(leaving * 9 + mote.tx * 0.3) * 1.6;
        } else if (this.id === 'snow') {
          x += Math.sin(leaving * 1.6 + mote.angle) * leaving * 7 + mote.tx * leaving * 0.6;
          y += leaving * (4 + mote.drift * 11);
        } else {
          x += Math.sin(leaving * 2 + mote.angle) * leaving * 5;
          y -= leaving * (4 + mote.drift * 9);
        }
      }
      const life = 1 - smoothstep(1.2, 4.2, leaving);
      if (life <= 0) continue;
      const glyph = home > 0.7 ? mote.glyph : 33 + ((i * 7 + scramble + mote.glyph) % 58);
      const twinkle = 0.75 + 0.25 * Math.sin(time * 3 + mote.angle * 4);
      const color = LOST.map(
        (v, c) => (v + (FOUND[this.id!][c]! - v) * home) * twinkle * life + this.struck * 0.4,
      ) as unknown as Rgb;
      layer.put(Math.round(col + x), Math.round(row + y), glyph, color, {
        depth,
        glow: Math.min(1, 0.3 + home * 0.45 + this.struck * 0.5) * life,
        paper: 0.7,
      });
    }
  }
}

interface Bolt {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  age: number;
  power: number;
  land: () => void;
}
const FLIGHT = 0.75;

/** Two words burnt together: a double helix of sparks that crosses the air. */
export class Bolts {
  private bolts: Bolt[] = [];

  cast(from: Bolt['from'], to: Bolt['to'], power: number, land: () => void) {
    this.bolts.push({ from, to, age: 0, power, land });
  }

  draw(layer: CellLayer, view: View, dt: number) {
    for (const bolt of this.bolts) {
      bolt.age += dt;
      const { from, to, power } = bolt;
      const head = Math.min(1, bolt.age / FLIGHT);
      for (let i = 0; i < 26; i++) {
        const t = head - i * 0.012;
        if (t < 0) break;
        const at = view.project(
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t + Math.sin(t * Math.PI) * 2.2,
          from[2] + (to[2] - from[2]) * t,
        );
        if (!at) continue;
        const wide = (1 - i / 26) * (1.2 + power * 2.4);
        for (const side of [1, -1]) {
          const spin = Math.sin(t * 34) * side;
          layer.char(
            Math.round(at.col + spin * wide),
            Math.round(at.row + Math.cos(t * 34) * side * wide * 0.45),
            i < 3 ? '@' : i < 9 ? '*' : i < 17 ? '+' : '.',
            side > 0 ? heatColor(1 - i / 30) : [0.6, 0.86, 1],
            { depth: 0.0005, glow: 1 - i / 26, paper: 0.8 },
          );
        }
      }
    }
    const landed = this.bolts.filter((bolt) => bolt.age >= FLIGHT);
    this.bolts = this.bolts.filter((bolt) => bolt.age < FLIGHT);
    for (const bolt of landed) bolt.land();
  }
}

export interface Sky {
  /** Pages on the table. */
  shown: number[];
  /** Pages the visitor has picked. */
  chosen: number[];
  /** The chosen ones hold the answer: they join. */
  joined: boolean;
}

const DUST: Rgb = [0.55, 0.64, 0.95];
const PAGE: Rgb = [0.75, 0.9, 1];
const PICKED: Rgb = [1, 0.84, 0.4];

/**
 * The Archive as a sky: every page is a star, set by where its meaning falls in
 * the projection of the real vectors, so neighbours talk about similar things.
 */
export function drawSky(
  layer: CellLayer,
  view: View,
  [x, y, z]: readonly [number, number, number],
  turn: number,
  sky: Sky,
  time: number,
  strength: number,
) {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const places = neurons.map(({ pos }) => {
    const [px, py, pz] = [pos[0] * 25, pos[1] * 17, pos[2] * 13];
    return view.project(x + px * cos + pz * sin, y + py, z - px * sin + pz * cos);
  });
  const middle = view.project(x, y, z);
  if (middle) {
    const wide = Math.min(layer.cols * 0.44, 56);
    gatherNight(layer, middle.col, middle.row, 0.0009, wide, wide * 0.4);
  }
  const ends = sky.chosen.map((i) => places[i]).filter((p) => p != null);
  if (sky.joined || ends.length > 1) {
    for (const [i, a] of ends.entries()) {
      const b = ends[(i + 1) % ends.length]!;
      if (ends.length === 2 && i === 1) break;
      const steps = Math.ceil(Math.hypot(b.col - a.col, (b.row - a.row) * 2));
      for (let s = 1; s < steps; s++) {
        const pulse = 0.5 + 0.5 * Math.sin(s * 0.5 - time * 8);
        if (!sky.joined && s % 3 !== 0) continue;
        layer.char(
          Math.round(a.col + ((b.col - a.col) * s) / steps),
          Math.round(a.row + ((b.row - a.row) * s) / steps),
          sky.joined ? (pulse > 0.6 ? '=' : '-') : '.',
          PICKED.map(
            (v) => v * (sky.joined ? 0.5 + pulse * 0.5 : 0.6) * strength,
          ) as unknown as Rgb,
          { depth: 0.0008, glow: sky.joined ? pulse : 0.1, paper: 0.8 },
        );
      }
    }
  }
  for (const [i, at] of places.entries()) {
    if (!at) continue;
    const chosen = sky.chosen.includes(i);
    const shown = chosen || sky.shown.includes(i);
    const twinkle = (0.7 + 0.3 * Math.sin(time * 2 + i * 1.7)) * strength;
    const color = (chosen ? PICKED : shown ? PAGE : DUST).map((v) => v * twinkle);
    const [col, row] = [Math.round(at.col), Math.round(at.row)];
    const style = { depth: 0.0007, glow: (chosen ? 1 : shown ? 0.6 : 0.2) * twinkle, paper: 0.3 };
    const ink = color as unknown as Rgb;
    layer.char(col, row, chosen ? '@' : shown ? '*' : i % 3 ? '.' : '+', ink, style);
    if (!shown) continue;
    // Pages on the table have rays; the chosen ones shine further.
    const ray = chosen ? 2 : 1;
    for (let r = 1; r <= ray; r++) {
      layer.char(col - r * 2, row, '-', ink, style);
      layer.char(col + r * 2, row, '-', ink, style);
      if (r > 1) continue;
      layer.char(col, row - 1, '|', ink, style);
      layer.char(col, row + 1, '|', ink, style);
    }
  }
}

/** Two green eyes that open in the dark sky. `open` goes from 0 to 1. */
export function drawEyes(layer: CellLayer, open: number, time: number) {
  if (open <= 0) return;
  const [middle, row] = [layer.cols / 2, layer.rows * 0.3];
  const wide = Math.min(15, layer.cols * 0.085);
  const gap = wide * 1.75;
  const blink = Math.sin(time * 0.9) > 0.985 ? 0.1 : 1;
  for (const side of [-1, 1]) {
    for (let x = -wide; x <= wide; x++) {
      const t = x / wide;
      const half = (1 - t * t) * wide * 0.3 * open * blink;
      // They slant towards the nose.
      const tilt = -x * side * 0.2;
      for (let y = Math.ceil(-half); y <= half; y++) {
        const pupil = Math.abs(x) < Math.max(1, wide * 0.09);
        const glow = 0.75 + 0.25 * Math.sin(time * 4 + x);
        layer.char(
          Math.round(middle + side * gap + x),
          Math.round(row + y + tilt),
          pupil ? '|' : Math.abs(y) > half - 1 ? '=' : '@',
          pupil ? [0.06, 0.16, 0.05] : [0.5 * glow, glow, 0.3 * glow],
          { depth: 0.9, glow: pupil ? 0 : glow, paper: 0.1 },
        );
      }
    }
  }
}

/** Something with wings goes over, far away, now and then. */
export function drawPasser(layer: CellLayer, time: number, every: number) {
  const t = (time % every) / 16;
  if (t > 1) return;
  const col = Math.round(-8 + t * (layer.cols + 16));
  const row = Math.round(layer.rows * (0.2 - 0.08 * Math.sin(t * Math.PI)));
  const up = Math.sin(time * 5) > 0;
  const rows = up
    ? ['\\\\      //', '  \\\\~~//>', '    \\/   ']
    : ['   ____  ', '~~/_||_\\>', ' //    \\\\'];
  rows.forEach((text, y) =>
    [...text].forEach((char, x) => {
      if (char !== ' ') {
        layer.char(col + x, row + y, char, [0.5, 0.2, 0.26], { depth: 0.95, paper: 1 });
      }
    }),
  );
}
