/** What cannot be walked through, seen from above. */
export interface Circle {
  x: number;
  z: number;
  r: number;
  /** Height of its top, in the world. */
  top: number;
}
export interface Box {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Turn round the vertical: its front (its +z side) looks at (sin turn, cos turn). */
  turn: number;
  top: number;
}
type Shape = { kind: 'circle'; at: Circle } | { kind: 'box'; at: Box };

const CELL = 6;
const key = (cx: number, cz: number) => (cx + 512) * 1024 + cz + 512;

/** Point of the world as seen from a box: across it and along it. */
export function inBox(box: Pick<Box, 'x' | 'z' | 'turn'>, x: number, z: number) {
  const [dx, dz] = [x - box.x, z - box.z];
  const [s, c] = [Math.sin(box.turn), Math.cos(box.turn)];
  return { u: dx * c - dz * s, v: dx * s + dz * c };
}
/** And back: a point of the box in the world. */
export function fromBox(box: Pick<Box, 'x' | 'z' | 'turn'>, u: number, v: number) {
  const [s, c] = [Math.sin(box.turn), Math.cos(box.turn)];
  return { x: box.x + u * c + v * s, z: box.z - u * s + v * c };
}

export class Obstacles {
  private readonly cells = new Map<number, Shape[]>();

  constructor(circles: readonly Circle[], boxes: readonly Box[]) {
    for (const at of circles) this.file({ kind: 'circle', at }, at.x, at.z, at.r);
    for (const at of boxes) this.file({ kind: 'box', at }, at.x, at.z, Math.hypot(at.w, at.d) / 2);
  }

  private file(shape: Shape, x: number, z: number, reach: number) {
    // One metre over, so asking for a single cell is enough for anybody's width.
    const r = reach + 1;
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
        const list = this.cells.get(key(cx, cz));
        if (list) list.push(shape);
        else this.cells.set(key(cx, cz), [shape]);
      }
  }

  private near(x: number, z: number): readonly Shape[] {
    return this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  }

  /** Where someone of radius `r` with their feet at `feet` ends up: out of everything. */
  push(x: number, z: number, r: number, feet: number): { x: number; z: number } {
    // Twice, because leaving one wall may mean entering the next one of a corner.
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const { kind, at } of this.near(x, z)) {
        if (at.top < feet + 0.35) continue;
        if (kind === 'circle') {
          const [dx, dz] = [x - at.x, z - at.z];
          const away = Math.hypot(dx, dz);
          const gap = at.r + r - away;
          if (gap <= 0) continue;
          x += (away > 1e-6 ? dx / away : 1) * gap;
          z += (away > 1e-6 ? dz / away : 0) * gap;
          moved = true;
          continue;
        }
        const { u, v } = inBox(at, x, z);
        const [cu, cv] = [
          Math.max(-at.w / 2, Math.min(at.w / 2, u)),
          Math.max(-at.d / 2, Math.min(at.d / 2, v)),
        ];
        const away = Math.hypot(u - cu, v - cv);
        if (away >= r) continue;
        let [nu, nv] = [u, v];
        if (away > 1e-6) {
          nu = cu + ((u - cu) / away) * r;
          nv = cv + ((v - cv) / away) * r;
        } else if (at.w / 2 - Math.abs(u) < at.d / 2 - Math.abs(v)) {
          nu = Math.sign(u || 1) * (at.w / 2 + r);
        } else {
          nv = Math.sign(v || 1) * (at.d / 2 + r);
        }
        ({ x, z } = fromBox(at, nu, nv));
        moved = true;
      }
      if (!moved) break;
    }
    return { x, z };
  }

  /** Does someone of radius `r` with their feet at `feet` fit here? */
  free(x: number, z: number, r: number, feet: number): boolean {
    return !this.near(x, z).some(({ kind, at }) => {
      if (at.top < feet + 0.35) return false;
      if (kind === 'circle') return Math.hypot(x - at.x, z - at.z) < at.r + r;
      const { u, v } = inBox(at, x, z);
      return (
        Math.hypot(Math.max(0, Math.abs(u) - at.w / 2), Math.max(0, Math.abs(v) - at.d / 2)) < r
      );
    });
  }

  /** Is this point of the air inside something wide? Thin trunks do not count. */
  solid(x: number, y: number, z: number, margin: number): boolean {
    return this.near(x, z).some(({ kind, at }) => {
      if (y > at.top + margin) return false;
      if (kind === 'circle') return at.r > 0.6 && Math.hypot(x - at.x, z - at.z) < at.r + margin;
      const { u, v } = inBox(at, x, z);
      return Math.abs(u) < at.w / 2 + margin && Math.abs(v) < at.d / 2 + margin;
    });
  }
}
