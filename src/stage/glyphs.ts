/** Every character the valley is written with: the 95 printable ones of ASCII, space first. */
export const GLYPHS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

export const glyphIndex = (char: string): number => {
  const at = GLYPHS.indexOf(char);
  if (at < 0 || char.length !== 1) throw new Error(`Not in ASCII: ${char}`);
  return at;
};

/** Characters that read as a line: they draw the edge of things. */
const LINES = '/\\|_-\'"`.,:;()^~=!';

/** A cell is compared in six regions, two across and three down, row by row. */
const REGIONS = 6;
/** Each region takes four samples, so it is 0, 1, 2, 3 or 4 quarters full. */
const LEVELS = 5;
/** The table is a square picture of this side. */
export const TABLE_SIDE = LEVELS ** (REGIONS / 2);

/** Place in the table of a cell, given how many quarters of each region are filled. */
export function tableIndex(quarters: ArrayLike<number>): number {
  let index = 0;
  for (let r = REGIONS - 1; r >= 0; r--) index = index * LEVELS + quarters[r]!;
  return index;
}

/**
 * For every way of filling a cell, the glyph whose shape is nearest. Working it out once
 * turns the search of each cell into a single look. `coverage` has six numbers per glyph.
 */
export function buildShapeTable(coverage: Float32Array, allowed = LINES): Uint8Array {
  const candidates = [...allowed].map(glyphIndex);
  // A typeface does not ink every region alike: each is measured against its own most.
  const most = Array.from({ length: REGIONS }, (_, r) =>
    Math.max(1e-6, ...candidates.map((g) => coverage[g * REGIONS + r]!)),
  );
  const shapes = candidates.map((g) => most.map((max, r) => coverage[g * REGIONS + r]! / max));
  const table = new Uint8Array(TABLE_SIDE ** 2);
  for (let i = 1; i < table.length; i++) {
    let nearest = Infinity;
    shapes.forEach((shape, c) => {
      let distance = 0;
      for (let r = 0, rest = i; r < REGIONS; r++, rest = Math.floor(rest / LEVELS))
        distance += (shape[r]! - (rest % LEVELS) / (LEVELS - 1)) ** 2;
      if (distance < nearest) {
        nearest = distance;
        table[i] = candidates[c]!;
      }
    });
  }
  return table;
}

export const ATLAS_COLUMNS = 16;
const FONT = 'ui-monospace, "Cascadia Mono", Consolas, Menlo, "DejaVu Sans Mono", monospace';

/** All the glyphs on one canvas, white on black, at the very size they are shown. */
export function drawAtlas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLUMNS * width;
  canvas.height = Math.ceil(GLYPHS.length / ATLAS_COLUMNS) * height;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#fff';
  pen.font = `600 ${height}px ${FONT}`;
  // Whatever typeface there is, its letters are made to fill the cell from side to side.
  const wide = pen.measureText('M').width;
  pen.font = `600 ${Math.min(height * 1.1, (height * width * 1.04) / wide)}px ${FONT}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  [...GLYPHS].forEach((glyph, i) => {
    const x = (i % ATLAS_COLUMNS) * width;
    const y = Math.floor(i / ATLAS_COLUMNS) * height;
    pen.save();
    pen.beginPath();
    pen.rect(x, y, width, height);
    pen.clip();
    pen.fillText(glyph, x + width / 2, y + height * 0.53);
    pen.restore();
  });
  return canvas;
}

/** Ink of every glyph in the six regions of its cell, from 0 to 1. */
export function measureCoverage(): Float32Array {
  const [w, h] = [24, 42];
  const atlas = drawAtlas(w, h);
  const { data } = atlas.getContext('2d')!.getImageData(0, 0, atlas.width, atlas.height);
  const coverage = new Float32Array(GLYPHS.length * REGIONS);
  const full = (w * h * 255) / REGIONS;
  for (let g = 0; g < GLYPHS.length; g++) {
    const left = (g % ATLAS_COLUMNS) * w;
    const top = Math.floor(g / ATLAS_COLUMNS) * h;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const region = Math.floor((y * 3) / h) * 2 + Math.floor((x * 2) / w);
        coverage[g * REGIONS + region]! += data[((top + y) * atlas.width + left + x) * 4]! / full;
      }
  }
  return coverage;
}
