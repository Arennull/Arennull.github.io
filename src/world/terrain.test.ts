import { describe, expect, it } from 'vitest';
import {
  BEACON,
  BRIDGE,
  CHAIN,
  HOUSES,
  SITES,
  START,
  VILLAGE,
  WATER_LEVEL,
  footing,
  ground,
  riverX,
  roadDistance,
  walkable,
  type Spot,
} from './terrain';
import { PLACES } from '../game/places';
import { Wanderer, wayTo } from './wanderer';

/** Walks for up to `seconds` and says how far from the goal it ended. */
function walk(from: Spot, to: Spot, seconds: number): number {
  const wanderer = new Wanderer();
  [wanderer.x, wanderer.z] = from;
  wanderer.goTo(to);
  for (let i = 0; i < seconds * 60; i++) wanderer.update(null, 1 / 60);
  return Math.hypot(wanderer.x - to[0], wanderer.z - to[1]);
}

describe('the valley', () => {
  it('starts on dry land, by the road', () => {
    expect(walkable(...START)).toBe(true);
    expect(roadDistance(...START)).toBeLessThan(1);
    expect(ground(...VILLAGE)).toBeGreaterThan(WATER_LEVEL + 2);
  });

  it('keeps the river wet along its whole course, and crossable only by the bridge', () => {
    for (let z = -140; z <= 140; z += 4) {
      expect(ground(riverX(z), z)).toBeLessThan(WATER_LEVEL - 1);
      if (Math.abs(z - BRIDGE[1]) > 3) expect(walkable(riverX(z), z)).toBe(false);
    }
    expect(walkable(...BRIDGE)).toBe(true);
    expect(footing(...BRIDGE)).toBeGreaterThan(WATER_LEVEL + 1);
  });

  it('puts the far beacons on real summits, apart from each other', () => {
    CHAIN.forEach(([x, y, z], i) => {
      expect(y).toBeGreaterThan(ground(...BEACON) + 15);
      for (const [ox, , oz] of CHAIN.slice(i + 1)) {
        expect(Math.hypot(x - ox, z - oz)).toBeGreaterThan(15);
      }
    });
  });
});

describe('the traveller', () => {
  it('takes the bridge only when the river lies between', () => {
    expect(wayTo(START, VILLAGE)).toHaveLength(1);
    expect(wayTo(START, BEACON)).toHaveLength(3);
  });

  it('can reach the beacon and come back without getting stuck', () => {
    const foot: Spot = [BEACON[0] - 4, BEACON[1] + 4];
    expect(walk(START, foot, 30)).toBeLessThan(1);
    expect(walk(foot, START, 30)).toBeLessThan(1);
  });

  it('can walk to every place of the map from the village, and to the hall from any of them', () => {
    for (const id of PLACES) {
      const { stop } = SITES[id];
      expect(walkable(...stop), id).toBe(true);
      expect(walk(START, stop, 45), `to ${id}`).toBeLessThan(1);
      expect(walk(stop, SITES.hall.stop, 60), `from ${id}`).toBeLessThan(1);
    }
  });

  it('walks round the houses, not through them', () => {
    for (const { x, z } of HOUSES) expect(walkable(x, z)).toBe(false);
    const around: Spot[] = [
      [-18, -4],
      [-18, 8],
      [-2, -17],
      [2, 17],
      [15, -14],
    ];
    for (const [dx, dz] of around) {
      const from: Spot = [VILLAGE[0] + dx, VILLAGE[1] + dz];
      expect(walk(from, START, 20), `from ${from}`).toBeLessThan(1);
      expect(walk(START, from, 20), `to ${from}`).toBeLessThan(1);
    }
  });

  it('gives up instead of pushing for ever against the water', () => {
    const wanderer = new Wanderer();
    wanderer.goTo([riverX(60) - 1, 60]);
    for (let i = 0; i < 60 * 30; i++) wanderer.update(null, 1 / 60);
    expect(wanderer.moving).toBe(false);
    expect(walkable(wanderer.x, wanderer.z)).toBe(true);
  });
});
