import { describe, expect, it } from 'vitest';
import { eye, follow, newBoom } from './boom';
import { fromBox, inBox, Obstacles } from './obstacles';
import { BODY, PACE, walk, type Footing, type Walker } from './walker';

const at = (x = 0, z = 0): Walker => ({ x, y: 0, z, yaw: 0, vx: 0, vz: 0 });
const flat = (obstacles = new Obstacles([], [])): Footing => ({
  height: () => 0,
  allowed: (x, z) => Math.abs(x) < 50 && Math.abs(z) < 50,
  obstacles,
});
const go = (me: Walker, x: number, z: number, seconds: number, on: Footing) => {
  let edge = false;
  for (let i = 0; i < seconds * 60; i++) edge = walk(me, { x, z }, 1 / 60, on) || edge;
  return edge;
};

describe('going on foot', () => {
  it('reaches its pace, turns to where it goes, and stops', () => {
    const me = at();
    go(me, PACE.jog, 0, 1, flat());
    expect(me.x).toBeGreaterThan(3);
    expect(me.yaw).toBeCloseTo(Math.PI / 2, 1);
    const x = me.x;
    go(me, 0, 0, 1, flat());
    expect(me.x - x).toBeLessThan(0.5);
    expect(me.vx).toBeCloseTo(0);
  });

  it('never enters a wall, and slides along it', () => {
    const wall = new Obstacles([], [{ x: 0, z: -5, w: 40, d: 1, turn: 0, top: 3 }]);
    const me = at();
    go(me, 2, -3, 4, flat(wall));
    expect(me.z).toBeGreaterThanOrEqual(-4.5 + BODY - 1e-3);
    expect(me.x).toBeGreaterThan(6);
  });

  it('gets out of a corner between two turned boxes', () => {
    const corner = new Obstacles(
      [{ x: 3, z: -3, r: 0.5, top: 3 }],
      [
        { x: 0, z: -4, w: 8, d: 1, turn: 0.4, top: 3 },
        { x: 4, z: 0, w: 1, d: 8, turn: 0.4, top: 3 },
      ],
    );
    const me = at();
    go(me, 3, -3, 5, flat(corner));
    expect(corner.solid(me.x, 1, me.z, 0)).toBe(false);
  });

  it('cannot be squeezed into a gap it would not come out of', () => {
    // Three stones round a hole: each way in is narrower than a body.
    const stones = [0, 1, 2].map((i) => {
      const a = (i * Math.PI * 2) / 3;
      return { x: Math.cos(a) * 1.6, z: Math.sin(a) * 1.6, r: 1.1, top: 3 };
    });
    for (let a = 0; a < Math.PI * 2; a += 0.05)
      for (const pace of [PACE.walk, PACE.sprint]) {
        const me = at(Math.sin(a) * 6, -Math.cos(a) * 6);
        go(me, -Math.sin(a) * pace, Math.cos(a) * pace, 5, flat(new Obstacles(stones, [])));
        expect(Math.hypot(me.x, me.z)).toBeGreaterThan(1);
      }
  });

  it('steps over what is low', () => {
    const kerb = new Obstacles([], [{ x: 0, z: -3, w: 9, d: 1, turn: 0, top: 0.2 }]);
    const me = at();
    go(me, 0, -4, 2, flat(kerb));
    expect(me.z).toBeLessThan(-5);
  });

  it('does not climb cliffs, wade deep nor leave the valley', () => {
    const me = at();
    go(me, 4, 0, 5, { ...flat(), height: (x) => Math.max(0, (x - 5) * 3) });
    expect(me.x).toBeLessThan(5.2);
    const swimmer = at();
    go(swimmer, 4, 0, 5, { ...flat(), height: (x) => Math.min(0, (5 - x) * 0.5) });
    expect(swimmer.x).toBeLessThan(6.1);
    const lost = at(45, 0);
    expect(go(lost, 4, 0, 5, flat())).toBe(true);
    expect(lost.x).toBeLessThan(50);
  });

  it('a point goes into a box and comes back', () => {
    const box = { x: 3, z: 4, turn: 0.7 };
    const p = fromBox(box, 1, 2);
    const { u, v } = inBox(box, p.x, p.z);
    expect(u).toBeCloseTo(1);
    expect(v).toBeCloseTo(2);
    // The front of a box is where `turn` says.
    const front = fromBox({ x: 0, z: 0, turn: Math.PI / 2 }, 0, 1);
    expect(front.x).toBeCloseTo(1);
    expect(front.z).toBeCloseTo(0);
  });
});

describe('the camera', () => {
  const open = { obstacles: new Obstacles([], []), height: () => 0, ceiling: () => Infinity };
  const settle = (air: typeof open, pitch = 0.16) => {
    const boom = { ...newBoom(0, 0, 0, 0), pitch };
    for (let i = 0; i < 240; i++) follow(boom, { x: 0, y: 0, z: 0 }, 1 / 60, air);
    return boom;
  };

  it('stays behind, to the south when it looks north', () => {
    const p = eye(settle(open));
    expect(p.z).toBeCloseTo(4.4 * Math.cos(0.16), 1);
    expect(p.x).toBeCloseTo(0);
  });

  it('comes closer before a wall, over the ground and under a ceiling', () => {
    const wall = new Obstacles([], [{ x: 0, z: 3, w: 10, d: 0.4, turn: 0, top: 4 }]);
    expect(eye(settle({ ...open, obstacles: wall })).z).toBeLessThan(2.8);
    expect(eye(settle(open, -0.5)).y).toBeGreaterThan(0.2);
    expect(eye(settle({ ...open, ceiling: () => 3 }, 1)).y).toBeLessThan(2.9);
  });
});
