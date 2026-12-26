import { Stencil, type CellLayer, type CellStyle } from '../engine/CellLayer';
import { glyphIndex } from '../engine/glyphs';
import { SAMPLES_X, SAMPLES_Y } from '../engine/shaders';
import { DragonHead } from './dragonHead';
import { heatColor } from './flames';
import { noise, smoothstep } from './terrain';

/** What it is made of: the things a model says when it does not know. */
const LIES =
  'trust me * no source needed * I am 100% certain * everyone knows this * it was always so * do not check * definitely true * ';
const LIE_GLYPHS = [...LIES].map(glyphIndex);

// Flat colours tell the parts apart when the stencil is read back.
const WEB = '#400000';
const BONE = '#ffb0a0';
const NECK = '#008000';

/** Width over height of a cell: the body is drawn in units of one cell's width. */
const CELL_ASPECT = 8 / 14;
const WINGSPAN = 172;
const HEIGHT = 112;

/** What the fight has done to it. Everything goes from 0 to 1. */
export interface Pose {
  /** How hard it breathes fire. */
  breath: number;
  /** How much of its wings has burnt away. */
  wound: number;
  /** The light in the hole of its chest. */
  heart: number;
  /** How much of it has already fallen, word by word. */
  undone: number;
  /** A blow just received. */
  struck: number;
}

/** A word that comes off and falls like a leaf. */
interface Leaf {
  x: number;
  y: number;
  sway: number;
  speed: number;
  life: number;
  glyph: number;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  glyph: number;
}

/** The Hallucination: a dragon whose wings are written, letter by letter, with lies. */
export class Dragon {
  private stencil: Stencil | null = null;
  private head: DragonHead | null = null;
  private scale = 1;
  private embers: Ember[] = [];
  private leaves: Leaf[] = [];
  private spoken = 0;

  constructor(private readonly table: Uint8Array) {}

  /** Fits it to the grid. */
  resize(cols: number, rows: number) {
    this.scale = Math.min(1.25, (cols * 1.05) / WINGSPAN, (rows * 1.25) / (HEIGHT * CELL_ASPECT));
    // On a narrow screen the wings may run off the sides; the face must not shrink away.
    this.scale = Math.max(this.scale, 0.62);
    this.stencil = new Stencil(
      Math.ceil(WINGSPAN * this.scale),
      Math.ceil(HEIGHT * CELL_ASPECT * this.scale),
      this.table,
    );
    this.head = new DragonHead(this.table, this.scale, CELL_ASPECT);
  }

  private wing(ctx: CanvasRenderingContext2D, side: 1 | -1, flap: number) {
    const p = (x: number, y: number): [number, number] => [x * side, y];
    const lift = flap * 16;
    const shoulder = p(9, 22);
    const elbow = p(33, -4 - lift * 0.7);
    const wrist = p(50, -26 - lift);
    const tips = [
      p(84, -8 - lift * 0.2 + flap * 4),
      p(76, 20 + lift * 0.35),
      p(56, 36 + lift * 0.5),
      p(33, 42 + lift * 0.35),
    ];
    const root = p(8, 44);

    ctx.fillStyle = WEB;
    ctx.beginPath();
    ctx.moveTo(...shoulder);
    ctx.lineTo(...elbow);
    ctx.lineTo(...wrist);
    ctx.quadraticCurveTo(70 * side, -28 - lift * 0.8, ...tips[0]!);
    let [px, py] = tips[0]!;
    for (const [x, y] of [...tips.slice(1), root]) {
      // Each stretch of skin hangs back towards the wrist.
      ctx.quadraticCurveTo(
        (px + x) / 2 + (wrist[0] - (px + x) / 2) * 0.3,
        (py + y) / 2 + (wrist[1] - (py + y) / 2) * 0.24,
        x,
        y,
      );
      [px, py] = [x, y];
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = BONE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(...shoulder);
    ctx.lineTo(...elbow);
    ctx.lineTo(...wrist);
    ctx.stroke();
    ctx.lineWidth = 1.3;
    for (const [i, tip] of tips.entries()) {
      ctx.beginPath();
      ctx.moveTo(...(i === 3 ? elbow : wrist));
      ctx.quadraticCurveTo(
        (wrist[0] + tip[0]) / 2 + side * (4 - i * 2),
        (wrist[1] + tip[1]) / 2 - 5,
        ...tip,
      );
      ctx.stroke();
    }
    // The claw at the bend of the wing.
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(...wrist);
    ctx.quadraticCurveTo(48 * side, -34 - lift, 42 * side, -36 - lift);
    ctx.stroke();
  }

  private neck(ctx: CanvasRenderingContext2D, sway: number) {
    ctx.fillStyle = NECK;
    const links = 14;
    for (let i = 0; i <= links; i++) {
      const t = i / links;
      const x = Math.sin(t * 3 + sway) * 5 * (1 - t);
      ctx.beginPath();
      ctx.ellipse(x, 58 - t * 52, 15 - t * 6, 7 - t * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, 66, 24, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Draws it centred on a cell. `breath` is how hard it breathes fire, 0–1;
   * `depth` puts it behind or in front of the mountains.
   */
  draw(
    layer: CellLayer,
    col: number,
    row: number,
    depth: number,
    time: number,
    dt: number,
    { breath, wound, heart, undone, struck }: Pose,
  ) {
    const stencil = this.stencil;
    if (!stencil) return;
    const { ctx } = stencil;
    const flap = Math.sin(time * 1.9) * 0.75 + Math.sin(time * 3.8 + 0.6) * 0.18;
    const sway = time * 0.9;
    const [middle, neckline] = [stencil.cols / 2, stencil.rows * 0.42];

    stencil.clear();
    ctx.setTransform(
      SAMPLES_X * this.scale,
      0,
      0,
      SAMPLES_Y * CELL_ASPECT * this.scale,
      middle * SAMPLES_X,
      neckline * SAMPLES_Y,
    );
    this.wing(ctx, -1, flap);
    this.wing(ctx, 1, flap);
    this.neck(ctx, sway);

    col += Math.sin(time * 47) * struck * 3;
    // It holds together until the words let go, all over and at random.
    const gone = (c: number, r: number) =>
      undone > 0 && ((c * 73 + r * 151 + c * r * 7) % 101) / 101 < undone * 1.05;
    const left = Math.round(col - middle);
    const top = Math.round(row - neckline - flap * 1.6);
    const drift = Math.floor(time * 4);
    const hot = 0.55 + 0.45 * breath;
    stencil.paint(({ col: c, row: r, glyph, full, color }) => {
      if (gone(c, r)) {
        if (dt > 0 && Math.random() < 0.004) this.shed(left + c, top + r);
        return;
      }
      const bone = color[0] > 0.6;
      const neck = color[1] > 0.4 && !bone;
      const style: CellStyle = { depth: depth + 0.004, paper: 0.1 };
      if (neck) {
        const scale = full ? glyphIndex('(){}~=<>'[(c + r * 3) % 8]!) : glyph;
        const belly = 1 - Math.min(1, Math.abs(c - middle) / (15 * this.scale));
        layer.put(
          left + c,
          top + r,
          scale,
          [0.42 + belly * 0.34, 0.16 + belly * 0.16, 0.22],
          style,
        );
      } else if (bone) {
        layer.put(left + c, top + r, glyph, [0.92, 0.62, 0.52], style);
      } else if (full) {
        // The skin of the wings is running text.
        const letter = LIE_GLYPHS[(c + r * 23 + drift) % LIE_GLYPHS.length]!;
        // It burns from the edge of the holes, and the holes stay.
        const skin = noise(c * 0.085 + 7, r * 0.16 + 3) - (wound * 0.62 + 0.14);
        if (wound > 0 && skin < 0) return;
        const ember = wound > 0 ? 1 - smoothstep(0, 0.06 + struck * 0.1, skin) : 0;
        const vein = 0.5 + 0.5 * Math.sin(c * 0.21 + r * 0.4 - time * 2);
        layer.put(
          left + c,
          top + r,
          letter,
          ember > 0.1
            ? heatColor(0.35 + ember * 0.6)
            : [(0.4 + vein * 0.34) * hot + 0.12, 0.09 + vein * 0.08, 0.2 + vein * 0.1],
          { ...style, glow: ember },
        );
      } else {
        layer.put(left + c, top + r, glyph, [1, 0.42, 0.32], style);
      }
    });

    if (struck > 0.4) {
      for (let i = 0; i < 5; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const [x, y] = [(20 + Math.random() * 50) * side, -20 + Math.random() * 44];
        this.shed(col + x * this.scale, row + y * CELL_ASPECT * this.scale);
      }
    }
    this.chest(layer, left + middle, top + neckline, depth, time, heart, undone);

    const nod = Math.sin(sway) * 0.8 - flap * 0.6;
    const gape = 1.5 + Math.sin(time * 1.3) + breath * 14;
    const faceCol = col + Math.cos(sway * 0.7) * 1.5;
    if (undone < 0.55)
      this.head?.draw(
        layer,
        faceCol,
        row + nod,
        { depth: Math.max(0.001, depth - 0.002), paper: 0.04 },
        time,
        gape,
        breath,
        smoothstep(0.35, 0.9, heart),
      );
    const mouth = row + nod + (30 + gape * 0.6) * CELL_ASPECT * this.scale;
    this.breathe(layer, faceCol, mouth, depth, dt, breath);
    this.fall(layer, depth, time, dt);
  }

  /** Clears away what fell off it in an earlier fight. */
  sweep() {
    this.leaves = [];
    this.embers = [];
  }

  private shed(x: number, y: number) {
    if (this.leaves.length > 700) return;
    this.leaves.push({
      x,
      y,
      sway: Math.random() * 7,
      speed: 5 + Math.random() * 8,
      life: 1,
      glyph: LIE_GLYPHS[this.spoken++ % LIE_GLYPHS.length]!,
    });
  }

  private fall(layer: CellLayer, depth: number, time: number, dt: number) {
    this.leaves = this.leaves.filter((leaf) => (leaf.life -= dt * 0.22) > 0);
    for (const leaf of this.leaves) {
      leaf.y += leaf.speed * dt;
      leaf.x += Math.sin(time * 2.2 + leaf.sway) * 9 * dt;
      const t = Math.min(1, leaf.life * 1.6);
      layer.put(
        Math.round(leaf.x),
        Math.round(leaf.y),
        leaf.glyph,
        [0.98 * t, (0.4 + leaf.life * 0.35) * t, 0.24 * t],
        { depth: Math.max(0.0005, depth - 0.004), glow: t * 0.5, paper: 0.8 },
      );
    }
  }

  /** The hole the tongs left. When the ember is back, light fills it. */
  private chest(
    layer: CellLayer,
    col: number,
    row: number,
    depth: number,
    time: number,
    heart: number,
    undone: number,
  ) {
    if (undone > 0.9) return;
    const [wide, tall] = [7.5 * this.scale, 9 * CELL_ASPECT * this.scale];
    const middle = row + 52 * CELL_ASPECT * this.scale;
    const reach = 1 + heart * 0.9;
    for (let y = -Math.ceil(tall * reach); y <= tall * reach; y++) {
      for (let x = -Math.ceil(wide * reach); x <= wide * reach; x++) {
        // The shape of a flame: round below, pointed above.
        const down = y / tall;
        const far = Math.hypot(x / wide / (down < 0 ? Math.max(0.15, 1 + down * 0.8) : 1), down);
        const lick = noise(x * 0.35 + 5, y * 0.4 - time * 2.6) * 0.35;
        const light = (reach - far) * heart + lick * heart;
        if (far > 1 && light < 0.25) continue;
        const rim = 1 - Math.min(1, Math.abs(far - 0.94) / 0.16);
        const glow = Math.max(light, rim * 0.6);
        if (glow < 0.12) {
          layer.char(Math.round(col + x), Math.round(middle + y), ' ', [0, 0, 0], {
            depth: depth + 0.001,
            paper: 0,
          });
          continue;
        }
        layer.char(
          Math.round(col + x),
          Math.round(middle + y),
          light > 0.7 ? '@' : light > 0.4 ? '*' : rim > 0.4 ? '%' : '+',
          heatColor(Math.min(0.98, light > 0.1 ? 0.45 + light * 0.5 : rim * 0.55)),
          { depth: depth + 0.001, glow: Math.min(1, glow), paper: 0.1 },
        );
      }
    }
  }

  /** Its fire is made of the same words. */
  private breathe(
    layer: CellLayer,
    col: number,
    row: number,
    depth: number,
    dt: number,
    breath: number,
  ) {
    const born = Math.min(60, Math.round(breath * 900 * dt));
    for (let i = 0; i < born; i++) {
      const angle = (Math.random() - 0.5) * 1.5;
      const speed = 34 + Math.random() * 34;
      this.embers.push({
        x: col + (Math.random() - 0.5) * 16 * this.scale,
        y: row,
        vx: Math.sin(angle) * speed * 1.5,
        vy: Math.cos(angle) * speed * 0.72,
        life: 1,
        glyph: LIE_GLYPHS[this.spoken++ % LIE_GLYPHS.length]!,
      });
    }
    this.embers = this.embers.filter((e) => (e.life -= dt * 1.05) > 0);
    for (const e of this.embers) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      layer.put(Math.round(e.x), Math.round(e.y), e.glyph, heatColor(e.life * 1.1), {
        depth: Math.max(0.0005, depth - 0.003),
        glow: e.life,
        paper: 0.3,
      });
    }
  }
}
