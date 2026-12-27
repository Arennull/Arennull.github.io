import { expect, it } from 'vitest';
import shapes from './structures.json';
import { BRIDGE, BRIDGE_HALF } from './terrain';
import { Valley } from './valley';
import { BODY, PACE, walk, type Walker } from './walker';

const valley = new Valley(shapes);
const DT = 1 / 60;
const standing = (x: number, z: number): Walker => ({
  x,
  y: valley.height(x, z),
  z,
  yaw: 0,
  vx: 0,
  vz: 0,
});
function go(me: Walker, way: number, pace: number, seconds: number) {
  const wish = { x: Math.sin(way) * pace, z: Math.cos(way) * pace };
  for (let t = 0; t < seconds; t += DT) walk(me, wish, DT, valley);
}
/** Tries every way, again and again, and says how far it ever got. */
function farthest(me: Walker, rounds: number): number {
  const { x, z } = me;
  let far = 0;
  for (let i = 0; i < rounds * 8 && far < 1.5; i++) {
    go(me, i * 2.4, PACE.jog, 1);
    far = Math.max(far, Math.hypot(me.x - x, me.z - z));
  }
  return far;
}

it('nowhere among trees and stones holds whoever walks in', () => {
  const caught: string[] = [];
  for (const [n, plant] of valley.plants.entries())
    for (let i = 0; i < 8; i++) {
      const way = i * 0.785 + n;
      const x = plant.x - Math.sin(way) * 4;
      const z = plant.z - Math.cos(way) * 4;
      if (!valley.allowed(x, z) || !valley.obstacles.free(x, z, BODY, valley.height(x, z)))
        continue;
      // Where nobody can go in is not a trap.
      if (farthest(standing(x, z), 2) < 1.5) continue;
      const me = standing(x, z);
      go(me, way + ((i % 3) - 1) * 0.15, i % 2 ? PACE.sprint : PACE.jog, 2);
      if (farthest(me, 6) < 1.5) caught.push(`${me.x.toFixed(1)}, ${me.z.toFixed(1)}`);
    }
  expect(caught).toEqual([]);
}, 30_000);

it('the three stones by the eastern shore let go', () => {
  const me = standing(81.21, -4.83);
  go(me, Math.atan2(3.49, -1.97), PACE.jog, 3);
  expect(farthest(me, 6)).toBeGreaterThan(1.5);
});

it('the bridge is crossed both ways, along its whole width', () => {
  const stuck: string[] = [];
  for (const side of [-1, 1])
    for (let across = -1.3; across <= 1.3; across += 0.1)
      for (const pace of [PACE.walk, PACE.sprint]) {
        const me = standing(BRIDGE[0] + across, BRIDGE[1] + side * (BRIDGE_HALF.length + 2.5));
        go(me, side > 0 ? Math.PI : 0, pace, 34 / pace);
        if ((me.z - BRIDGE[1]) * side > -BRIDGE_HALF.length - 1)
          stuck.push(`${side} ${across.toFixed(1)}: ${me.x.toFixed(1)}, ${me.z.toFixed(1)}`);
      }
  expect(stuck).toEqual([]);
});
