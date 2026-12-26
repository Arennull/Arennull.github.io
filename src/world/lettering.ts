import { Stencil, type CellLayer, type Rgb } from '../engine/CellLayer';
import { GLYPHS } from '../engine/glyphs';
import { SAMPLES_X, SAMPLES_Y } from '../engine/shaders';

const FACE = 'Georgia, "Times New Roman", serif';
const TOP: Rgb = [1, 0.95, 0.72];
const BOTTOM: Rgb = [0.93, 0.52, 0.2];
const SETTLE_SECONDS = 1.6;
const SOFT_HYPHEN = '\u00ad';

/** Big letters made of letters, that sort themselves out of noise. */
export class Lettering {
  private stencil: Stencil | null = null;
  private row = 0;

  constructor(
    private readonly text: string,
    private readonly table: Uint8Array,
  ) {}

  /** One line on a wide grid; on a narrow one it breaks where the text has a soft hyphen. */
  resize(cols: number, rows: number) {
    const parts = this.text.split(SOFT_HYPHEN);
    const lines = cols < 110 ? parts : [parts.join('')];
    const longest = Math.max(...lines.map((l) => l.length));
    const width = Math.min(cols - 4, 176);
    // Letters are about half as wide as they are tall, and cells twice as tall as wide.
    const lineRows = Math.max(6, Math.min(15, Math.round((width / longest) * 1.12)));
    this.stencil = new Stencil(width, lineRows * lines.length, this.table);
    this.row = Math.max(2, Math.round(rows * 0.2 - (lines.length - 1) * lineRows * 0.3));
    const { ctx } = this.stencil;
    this.stencil.clear();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    lines.forEach((line, i) => {
      const height = lineRows * SAMPLES_Y;
      ctx.font = `700 ${Math.round(height * 0.86)}px ${FACE}`;
      const room = width * SAMPLES_X;
      const stretch = Math.min(1.12, (room * 0.98) / ctx.measureText(line).width);
      ctx.setTransform(stretch, 0, 0, 1, room / 2, height * (i + 0.76));
      ctx.fillText(line, 0, 0);
    });
  }

  /** `age` is the seconds it has been on screen; as `strength` goes to 0 its letters blow away. */
  draw(layer: CellLayer, age: number, strength: number) {
    const stencil = this.stencil;
    if (!stencil || strength <= 0) return;
    const left = Math.round((layer.cols - stencil.cols) / 2);
    const scramble = Math.floor(age * 18);
    stencil.paint(({ col, row, glyph, full }) => {
      const seed = ((col * 73 + row * 151) % 97) / 97;
      const settled = age / SETTLE_SECONDS - (col / stencil.cols) * 0.7;
      if (settled < seed * 0.3 || seed > strength) return;
      const wild = settled < seed * 0.3 + 0.3;
      const t = row / stencil.rows;
      const sheen = Math.max(0, 1 - Math.abs(col - ((age * 42) % 420) + row) / 7) * 0.5;
      const color = TOP.map((v, i) => v + (BOTTOM[i]! - v) * t + sheen);
      const noise = (col * 31 + row * 17 + scramble * 13) % (GLYPHS.length - 1);
      const letter = wild ? noise + 1 : full ? 3 + ((col + row) % 2) * 5 : glyph;
      layer.put(left + col, this.row + row, letter, color as unknown as Rgb, {
        depth: 0.0002,
        glow: wild ? 0.8 : 0.3,
        paper: 0.12,
      });
    });
  }
}
