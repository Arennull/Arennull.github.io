import { expect, it } from 'vitest';
import { seeded } from '../lib/random';
import { STRUCTURES } from './level';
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

it('no corner of a building holds whoever runs into it', () => {
  const next = seeded(11);
  const caught: string[] = [];
  let runs = 0;
  for (const at of STRUCTURES)
    for (let i = 0; i < 60; i++) {
      const [x, z] = [at.x + (next() - 0.5) * 13, at.z + (next() - 0.5) * 13];
      if (!valley.obstacles.free(x, z, BODY, valley.height(x, z))) continue;
      if (farthest(standing(x, z), 2) < 1.5) continue;
      const me = standing(x, z);
      const way = next() * Math.PI * 2;
      for (let k = 0; k < 5; k++) go(me, way + (next() - 0.5) * 1.4, PACE.sprint, 0.6);
      runs++;
      if (farthest(me, 8) < 1.5) caught.push(`${at.model} ${me.x.toFixed(1)}, ${me.z.toFixed(1)}`);
    }
  expect(runs).toBeGreaterThan(300);
  expect(caught).toEqual([]);
}, 30_000);

it('the loaf by the fireplace of the workshop can be fetched at a run', () => {
  const next = seeded(5);
  let caught = 0;
  for (let i = 0; i < 300; i++) {
    const me = standing(13.543, 46.024);
    for (let k = 0; k < 6; k++) go(me, 3.125 + (next() - 0.5) * 1.6, PACE.sprint, 0.4);
    if (farthest(me, 6) < 1.5) caught++;
  }
  expect(caught).toBe(0);
}, 30_000);

it('the banks can be walked along, past the bridge', () => {
  const stuck: string[] = [];
  for (const side of [-1, 1])
    for (let across = 2.6; across <= 5; across += 0.2)
      for (const hand of [-1, 1]) {
        const x = BRIDGE[0] + across * hand;
        const me = standing(x, BRIDGE[1] + side * (BRIDGE_HALF.length - 2.5));
        if (me.y < 0 || !valley.obstacles.free(me.x, me.z, BODY, me.y)) continue;
        go(me, side > 0 ? 0 : Math.PI, PACE.jog, 2);
        if (Math.abs(me.z - BRIDGE[1]) < BRIDGE_HALF.length + 1)
          stuck.push(`${side} ${x.toFixed(1)}: ${me.x.toFixed(1)}, ${me.z.toFixed(1)}`);
      }
  expect(stuck).toEqual([]);
});
