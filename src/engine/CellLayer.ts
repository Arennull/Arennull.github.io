import { LEVELS, REGIONS, glyphIndex, tableIndex } from './glyphs';
import { SAMPLES_X, SAMPLES_Y } from './shaders';
import type { Drawing } from './sprite';

/** Red, green and blue from 0 to 1. */
export type Rgb = readonly [number, number, number];

export interface CellStyle {
  /** 0 is touching the camera, 1 is as far as it sees. */
  depth: number;
  /** How much light it gives off, 0–1. */
  glow?: number;
  /** How much of the world shows behind the letter, 0–1. */
  paper?: number;
}

const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));

/** The grid of letters laid over the world: people, beasts, sparks and lettering. */
export class CellLayer {
  cols = 0;
  rows = 0;
  /** Colour, and the glyph in the fourth byte. */
  ink = new Uint8Array(0);
  /** Depth in two bytes, glow, and how much paper shows. */
  data = new Uint8Array(0);

  resize(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.ink = new Uint8Array(cols * rows * 4);
    this.data = new Uint8Array(cols * rows * 4);
  }

  clear() {
    this.data.fill(0);
  }

  put(col: number, row: number, glyph: number, color: Rgb, style: CellStyle, shade = 1) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    // Textures start at the bottom row.
    const at = ((this.rows - 1 - row) * this.cols + col) * 4;
    const depth = Math.max(1 / 65025, Math.min(0.999, style.depth));
    const current = this.data[at]! / 255 + this.data[at + 1]! / 65025;
    if (current > 0 && current < depth - 1e-4) return;
    this.ink[at] = byte(color[0] * shade);
    this.ink[at + 1] = byte(color[1] * shade);
    this.ink[at + 2] = byte(color[2] * shade);
    this.ink[at + 3] = glyph;
    const high = Math.floor(depth * 255);
    this.data[at] = high;
    this.data[at + 1] = Math.round((depth * 255 - high) * 255);
    this.data[at + 2] = byte(style.glow ?? 0);
    this.data[at + 3] = byte(style.paper ?? 0.6);
  }

  char(col: number, row: number, char: string, color: Rgb, style: CellStyle) {
    this.put(col, row, glyphIndex(char), color, style);
  }

  draw(
    drawing: Drawing,
    col: number,
    row: number,
    palette: Record<string, Rgb>,
    style: CellStyle,
    shade = 1,
  ) {
    for (let y = 0; y < drawing.height; y++) {
      const letters = drawing.rows[y]!;
      const tint = drawing.tint[y]!;
      for (let x = 0; x < drawing.width; x++) {
        const color = palette[tint[x]!];
        if (color) this.put(col + x, row + y, glyphIndex(letters[x]!), color, style, shade);
      }
    }
  }
}

/** Decides letter and colour of a cell that a stencil fills only in part or whole. */
export type Painter = (cell: {
  col: number;
  row: number;
  glyph: number;
  full: boolean;
  color: Rgb;
}) => void;

/**
 * An ordinary 2D canvas whose shapes come out as letters: paths, curves and
 * lettering are drawn small, and each cell takes the glyph with that outline.
 */
export class Stencil {
  readonly ctx: CanvasRenderingContext2D;
  readonly cols: number;
  readonly rows: number;
  private readonly table: Uint8Array;

  constructor(cols: number, rows: number, table: Uint8Array) {
    const canvas = document.createElement('canvas');
    canvas.width = cols * SAMPLES_X;
    canvas.height = rows * SAMPLES_Y;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No 2D canvas for the stencil.');
    this.ctx = ctx;
    this.cols = cols;
    this.rows = rows;
    this.table = table;
  }

  clear() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
  }

  paint(paint: Painter) {
    const { width, height } = this.ctx.canvas;
    const pixels = this.ctx.getImageData(0, 0, width, height).data;
    const quarters = new Array<number>(REGIONS).fill(0);
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        quarters.fill(0);
        let count = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        for (let y = 0; y < SAMPLES_Y; y++) {
          for (let x = 0; x < SAMPLES_X; x++) {
            const at = ((row * SAMPLES_Y + y) * width + col * SAMPLES_X + x) * 4;
            if (pixels[at + 3]! < 128) continue;
            quarters[(y >> 1) * 2 + (x >> 1)]! += 1;
            count += 1;
            r += pixels[at]!;
            g += pixels[at + 1]!;
            b += pixels[at + 2]!;
          }
        }
        if (count < 2) continue;
        const scale = 1 / (count * 255);
        paint({
          col,
          row,
          glyph: this.table[tableIndex(quarters)]!,
          full: quarters.every((q) => q === LEVELS - 1),
          color: [r * scale, g * scale, b * scale],
        });
      }
    }
  }
}
