/** Every character the world is drawn with: the 95 printable ones of ASCII, space first. */
export const GLYPHS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

export const glyphIndex = (char: string): number => {
  const code = char.charCodeAt(0) - 32;
  return code >= 0 && code < GLYPHS.length ? code : 0;
};

/** Characters that read as a line: they draw the outline of things. */
export const LINE_GLYPHS = '/\\|_-\'"`.,:;()<>^~=+!';
/** Characters with body: they draw lettering and solid shapes. */
export const INK_GLYPHS = ' .,:;\'"`-_=+/\\|()[]<>^~!7LJTYVPbdqp98#%&@MWNHXo*';

/** A cell is compared in six regions, two across and three down, row by row. */
export const REGIONS = 6;
/** Each region covers four samples, so it is 0, 1, 2, 3 or 4 quarters full. */
export const LEVELS = 5;
export const TABLE_SIZE = LEVELS ** REGIONS;

/** Position in the table of a cell, given how many quarters of each region are filled. */
export function tableIndex(quarters: ArrayLike<number>): number {
  let index = 0;
  for (let r = REGIONS - 1; r >= 0; r--) index = index * LEVELS + quarters[r]!;
  return index;
}

/** Ink in each region of each glyph, from 0 to 1; one row of REGIONS values per glyph. */
export type Coverage = Float32Array;

/**
 * For every possible way of filling a cell, the glyph whose shape is nearest.
 * Working this out once turns the search per cell into a single lookup.
 */
export function buildShapeTable(coverage: Coverage, allowed: string): Uint8Array {
  const candidates = [...new Set([...allowed].map(glyphIndex))];
  // Regions are not inked alike by a typeface: scale each by its own maximum.
  const peak = Array.from({ length: REGIONS }, (_, r) =>
    Math.max(1e-6, ...candidates.map((g) => coverage[g * REGIONS + r]!)),
  );
  const shapes = candidates.map((g) => peak.map((max, r) => coverage[g * REGIONS + r]! / max));

  const table = new Uint8Array(TABLE_SIZE);
  const cell = new Array<number>(REGIONS).fill(0);
  for (let i = 1; i < TABLE_SIZE; i++) {
    for (let r = 0, rest = i; r < REGIONS; r++, rest = Math.floor(rest / LEVELS)) {
      cell[r] = (rest % LEVELS) / (LEVELS - 1);
    }
    let best = 0;
    let bestDistance = Infinity;
    shapes.forEach((shape, c) => {
      let distance = 0;
      for (let r = 0; r < REGIONS; r++) distance += (shape[r]! - cell[r]!) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = candidates[c]!;
      }
    });
    table[i] = best;
  }
  return table;
}

const FONT = '"JetBrains Mono Variable", ui-monospace, monospace';
const fontOf = (cellHeight: number) => `700 ${Math.round(cellHeight * 0.86)}px ${FONT}`;

export const loadFont = () => document.fonts.load(fontOf(20)).catch(() => []);

function context(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D canvas to draw the letters on.');
  return ctx;
}

export const ATLAS_COLUMNS = 16;

/** All the glyphs on one canvas, white on black, at the exact size they are shown. */
export function drawAtlas(cellWidth: number, cellHeight: number): HTMLCanvasElement {
  const rows = Math.ceil(GLYPHS.length / ATLAS_COLUMNS);
  const ctx = context(ATLAS_COLUMNS * cellWidth, rows * cellHeight);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#fff';
  ctx.font = fontOf(cellHeight);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [...GLYPHS].forEach((glyph, i) => {
    const x = (i % ATLAS_COLUMNS) * cellWidth;
    const y = Math.floor(i / ATLAS_COLUMNS) * cellHeight;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cellWidth, cellHeight);
    ctx.clip();
    ctx.fillText(glyph, x + cellWidth / 2, y + cellHeight * 0.53);
    ctx.restore();
  });
  return ctx.canvas;
}

/** Measures the ink of every glyph in the six regions of its cell. */
export function measureCoverage(): Coverage {
  const [w, h] = [32, 54];
  const atlas = drawAtlas(w, h);
  const pixels = atlas.getContext('2d')!.getImageData(0, 0, atlas.width, atlas.height).data;
  const coverage = new Float32Array(GLYPHS.length * REGIONS);
  for (let g = 0; g < GLYPHS.length; g++) {
    const left = (g % ATLAS_COLUMNS) * w;
    const top = Math.floor(g / ATLAS_COLUMNS) * h;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const region = Math.floor((y * 3) / h) * 2 + Math.floor((x * 2) / w);
        coverage[g * REGIONS + region]! += pixels[((top + y) * atlas.width + left + x) * 4]!;
      }
    }
  }
  const full = (w * h * 255) / REGIONS;
  return coverage.map((ink) => ink / full);
}
