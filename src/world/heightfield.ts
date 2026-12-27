import { ground, REACH } from './terrain';

/** Half the side of everything that is drawn. */
export const HORIZON = 620;

/**
 * Grid lines in metres: one per metre where people walk, and further and further apart
 * towards the mountains, so the near ground is fine and nothing has to be stitched.
 */
export const LINES: Float32Array = (() => {
  const outer: number[] = [];
  for (let at = REACH, gap = 1; at < HORIZON;) {
    gap = Math.min(gap * 1.12, 26);
    at += gap;
    outer.push(at);
  }
  const inner = Array.from({ length: REACH * 2 + 1 }, (_, i) => i - REACH);
  return Float32Array.from([...outer.map((v) => -v).reverse(), ...inner, ...outer]);
})();
const SIDE = LINES.length;
const FIRST = LINES.indexOf(-REACH);

/** The ground sampled once, so that feet, props and the drawn surface all agree. */
export class Heightfield {
  readonly side = SIDE;
  readonly heights = new Float32Array(SIDE * SIDE);

  constructor() {
    for (let row = 0; row < SIDE; row++)
      for (let col = 0; col < SIDE; col++)
        this.heights[row * SIDE + col] = ground(LINES[col]!, LINES[row]!);
  }

  /** Height on the very triangle that is drawn. Only for where people walk. */
  at(x: number, z: number): number {
    const limit = REACH * 2 - 0.001;
    const cx = Math.max(0, Math.min(limit, x + REACH));
    const cz = Math.max(0, Math.min(limit, z + REACH));
    const [ix, iz] = [Math.floor(cx), Math.floor(cz)];
    const [fx, fz] = [cx - ix, cz - iz];
    const i = (FIRST + iz) * SIDE + FIRST + ix;
    const h = this.heights;
    const [nw, ne, sw, se] = [h[i]!, h[i + 1]!, h[i + SIDE]!, h[i + SIDE + 1]!];
    // The two triangles of a cell meet along the line from north-east to south-west.
    return fx + fz < 1
      ? nw + (ne - nw) * fx + (sw - nw) * fz
      : se + (sw - se) * (1 - fx) + (ne - se) * (1 - fz);
  }

  /** Height anywhere, also beyond the walkable square: near enough for a tree. */
  around(x: number, z: number): number {
    const line = (v: number) => {
      let [low, high] = [0, SIDE - 1];
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (LINES[middle]! <= v) low = middle;
        else high = middle;
      }
      return { i: low, t: (v - LINES[low]!) / (LINES[high]! - LINES[low]!) };
    };
    const [col, row] = [line(x), line(z)];
    const at = (r: number, c: number) => this.heights[r * SIDE + c]!;
    const north = at(row.i, col.i) * (1 - col.t) + at(row.i, col.i + 1) * col.t;
    const south = at(row.i + 1, col.i) * (1 - col.t) + at(row.i + 1, col.i + 1) * col.t;
    return north * (1 - row.t) + south * row.t;
  }

  /** Corners of the triangles, facing up. */
  indices(): Uint32Array<ArrayBuffer> {
    const out = new Uint32Array((SIDE - 1) * (SIDE - 1) * 6);
    let o = 0;
    for (let row = 0; row < SIDE - 1; row++)
      for (let col = 0; col < SIDE - 1; col++) {
        const nw = row * SIDE + col;
        out.set([nw, nw + SIDE, nw + 1, nw + 1, nw + SIDE, nw + SIDE + 1], o);
        o += 6;
      }
    return out;
  }
}
