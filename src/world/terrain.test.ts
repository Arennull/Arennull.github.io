import { describe, expect, it } from 'vitest';
import { Heightfield, LINES } from './heightfield';
import {
  BRIDGE,
  BRIDGE_HALF,
  bridgeDeck,
  ground,
  GROVE,
  LOOKOUT,
  onBridge,
  REACH,
  riverZ,
  ROADS,
  roadDistance,
  RUINS,
  slope,
  START,
  VILLAGE,
  WATER_LEVEL,
} from './terrain';

const along = (step: number) =>
  ROADS.flatMap((road) =>
    road.slice(1).flatMap(([bx, bz], i) => {
      const [ax, az] = road[i]!;
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / step);
      return Array.from({ length: n }, (_, k) => {
        const t = k / n;
        return [ax + (bx - ax) * t, az + (bz - az) * t] as const;
      });
    }),
  );

describe('the valley', () => {
  it('every road can be walked: dry, and never too steep', () => {
    for (const [x, z] of along(0.5)) {
      if (onBridge(x, z)) continue;
      expect(ground(x, z), `(${x}, ${z})`).toBeGreaterThan(WATER_LEVEL + 0.6);
      expect(slope(x, z), `(${x}, ${z})`).toBeLessThan(0.75);
    }
  });

  it('the bridge meets the ground at both ends', () => {
    for (const end of [-1, 1]) {
      const z = BRIDGE[1] + end * BRIDGE_HALF.length;
      expect(Math.abs(bridgeDeck(z) - ground(BRIDGE[0], z))).toBeLessThan(0.45);
    }
  });

  it('the river can only be crossed by the bridge', () => {
    for (let x = -REACH; x <= REACH; x += 1)
      expect(ground(x, riverZ(x)), `x ${x}`).toBeLessThan(WATER_LEVEL - 1.2);
  });

  it('the hill of the ruins rises over the village', () => {
    expect(ground(...RUINS)).toBeGreaterThan(ground(...VILLAGE) + 18);
    expect(ground(...LOOKOUT)).toBeGreaterThan(12);
    expect(ground(...START)).toBeGreaterThan(ground(...VILLAGE) + 5);
  });

  it('places are level enough to stand and fight', () => {
    for (const [at, radius] of [
      [RUINS, 11],
      [VILLAGE, 16],
      [GROVE, 5],
      [LOOKOUT, 5],
    ] as const)
      for (let a = 0; a < 12; a++)
        expect(slope(at[0] + Math.cos(a) * radius, at[1] + Math.sin(a) * radius)).toBeLessThan(
          0.12,
        );
  });

  it('roads know where they are', () => {
    expect(roadDistance(...VILLAGE)).toBeCloseTo(0);
    expect(roadDistance(VILLAGE[0] + 60, VILLAGE[1])).toBeGreaterThan(20);
  });

  it('feet and the drawn ground agree', () => {
    const field = new Heightfield();
    expect(field.at(...VILLAGE)).toBeCloseTo(ground(...VILLAGE), 4);
    for (const [x, z] of along(7.3))
      expect(Math.abs(field.at(x, z) - ground(x, z))).toBeLessThan(0.12);
    expect(field.heights.length).toBe(LINES.length ** 2);
    expect(field.heights.every(Number.isFinite)).toBe(true);
  });
});
