import type { CellLayer, Rgb } from '../engine/CellLayer';
import { glyphIndex } from '../engine/glyphs';
import { FAR } from './surface';
import { noise, smoothstep } from './terrain';
import type { View } from './View';

const LETTERS = [...".',:^*%&@#"].map(glyphIndex);
const HEAT: Rgb[] = [
  [0.55, 0.1, 0.05],
  [0.9, 0.26, 0.06],
  [1, 0.52, 0.12],
  [1, 0.78, 0.3],
  [1, 0.95, 0.72],
];

export function heatColor(heat: number): Rgb {
  const at = Math.max(0, Math.min(0.999, heat)) * (HEAT.length - 1);
  const [a, b] = [HEAT[Math.floor(at)]!, HEAT[Math.floor(at) + 1]!];
  const t = at % 1;
  return [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as unknown as Rgb;
}

/** Metres from the camera at which a fire is gone, and at which it is whole again. */
const TOO_CLOSE = { gone: 3, whole: 8 };

/** A fire of `fullSize` metres, redrawn from noise that rises with time. */
export function drawFlame(
  layer: CellLayer,
  view: View,
  [x, y, z]: readonly [number, number, number],
  fullSize: number,
  time: number,
) {
  const foot = view.project(x, y, z);
  if (!foot) return;
  // Walking through a fire must not fill the screen with it.
  const size = fullSize * smoothstep(TOO_CLOSE.gone, TOO_CLOSE.whole, foot.depth * FAR);
  if (size <= 0) return;
  const height = Math.max(2, size * 1.5 * foot.rowsPerMetre);
  const half = Math.max(0.8, size * 0.52 * foot.colsPerMetre);
  const style = { depth: Math.max(0.001, foot.depth - 0.006), paper: 0.35 };
  const reach = Math.ceil(half * 1.4);
  const [col, row] = [Math.round(foot.col), Math.round(foot.row)];
  const top = Math.min(height * 1.25, row + 1);
  const left = Math.max(-reach, -col);
  const right = Math.min(reach, layer.cols - 1 - col);
  for (let up = Math.max(0, row - layer.rows + 1); up < top; up++) {
    const rise = up / height;
    for (let side = left; side <= right; side++) {
      const lean = (noise(rise * 2.2 - time * 1.7, x) - 0.5) * rise * 1.3;
      const across = Math.abs(side / half - lean);
      const lick = noise((side / half) * 2.4 + x, rise * 3.2 - time * 3.4);
      const heat = 1.05 - rise * 0.95 - across ** 2 * (0.8 + rise) + (lick - 0.5) * 1.1;
      if (heat <= 0.06) continue;
      const glyph = LETTERS[Math.min(LETTERS.length - 1, Math.floor(heat * LETTERS.length))]!;
      layer.put(col + side, row - up, glyph, heatColor(heat * 1.05), {
        ...style,
        glow: Math.min(1, heat * 1.1),
      });
    }
  }
}

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  span: number;
}

/** Embers that leave a fire and drift away. */
export class Sparks {
  private sparks: Spark[] = [];
  private owed = 0;

  constructor(
    private readonly most: number,
    /** Dust gives no light: it takes this colour instead of that of fire. */
    private readonly dust?: Rgb,
  ) {}

  /** Throws `rate` embers per second from a point. */
  feed(x: number, y: number, z: number, rate: number, dt: number, force = 1, wide = 1.6) {
    this.owed += rate * dt;
    while (this.owed >= 1) {
      this.owed -= 1;
      if (this.sparks.length >= this.most) continue;
      const span = (1.2 + Math.random() * 2.4) * (this.dust ? 0.35 : 1);
      this.sparks.push({
        x: x + (Math.random() - 0.5) * wide,
        y: y + Math.random() * wide * 0.6,
        z: z + (Math.random() - 0.5) * wide,
        vx: (Math.random() - 0.3) * 2.6 * force,
        vy: (2 + Math.random() * 4) * force,
        vz: (Math.random() - 0.5) * 2.6 * force,
        life: span,
        span,
      });
    }
  }

  update(layer: CellLayer, view: View, dt: number) {
    this.sparks = this.sparks.filter((s) => (s.life -= dt) > 0);
    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy *= 1 - 0.35 * dt;
      const at = view.project(s.x, s.y, s.z);
      if (!at) continue;
      const age = s.life / s.span;
      const { dust } = this;
      layer.char(
        Math.round(at.col),
        Math.round(at.row),
        age > 0.6 ? '*' : age > 0.3 ? '+' : '.',
        dust ? (dust.map((v) => v * (0.4 + age * 0.6)) as unknown as Rgb) : heatColor(age),
        { depth: at.depth, glow: dust ? 0 : age * 0.8, paper: 1 },
      );
    }
  }
}
