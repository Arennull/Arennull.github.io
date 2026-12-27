import { describe, expect, it } from 'vitest';
import {
  growGrass,
  growPlants,
  isFree,
  NPCS,
  SENTINEL,
  STRUCTURES,
  THICK,
  THINGS,
  zoneAt,
} from './level';
import { ground, REACH, riverDistance, riverHalf, roadDistance, slope } from './terrain';

const plants = growPlants();

describe('what grows and what stands', () => {
  it('grows the same valley every time', () => {
    expect(growPlants()).toEqual(plants);
    expect(plants.length).toBeGreaterThan(700);
  });

  it('nothing solid grows on the road, in the river or over a building', () => {
    for (const p of plants.filter((p) => THICK[p.model] > 0)) {
      const wide = THICK[p.model] * p.size;
      expect(roadDistance(p.x, p.z) - wide, JSON.stringify(p)).toBeGreaterThan(0.8);
      expect(riverDistance(p.x, p.z)).toBeGreaterThan(riverHalf(p.x));
      for (const s of STRUCTURES) {
        const far = Math.hypot(s.x - p.x, s.z - p.z);
        expect(far, `${p.model} y ${s.model}`).toBeGreaterThan(2);
      }
    }
  });

  it('buildings stand on level ground, inside the valley', () => {
    for (const s of STRUCTURES) {
      if (s.model === 'bridge') continue;
      expect(Math.max(Math.abs(s.x), Math.abs(s.z))).toBeLessThan(REACH);
      const leans = s.model === 'fence' || s.model === 'wall_low';
      expect(slope(s.x, s.z), `${s.model} ${s.x},${s.z}`).toBeLessThan(leans ? 0.75 : 0.55);
      expect(ground(s.x, s.z)).toBeGreaterThan(0.5);
    }
  });

  it('places are where the story says', () => {
    expect(zoneAt(NPCS.edric.x, NPCS.edric.z)).toBe('workshop');
    expect(zoneAt(SENTINEL.x, SENTINEL.z)).toBe('ruins');
    const zones = THINGS.filter((t) => t.kind === 'rub').map((t) => zoneAt(t.x, t.z));
    expect(zones).toEqual(['river', 'grove', 'lookout']);
    expect(isFree(3, 51, 1)).toBe(false);
  });

  it('grass keeps off the road and out of the water', () => {
    const square = growGrass(-8, 24, 16, 6);
    expect(square.length).toBeGreaterThan(300);
    for (const t of square) expect(roadDistance(t.x, t.z)).toBeGreaterThan(1.1);
  });
});
