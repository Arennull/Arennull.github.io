import { turnTo, heading } from '../game/duel';
import type { Obstacles } from './obstacles';

/** Whoever goes on foot. */
export interface Walker {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Speed over the ground, in metres per second. */
  vx: number;
  vz: number;
}

export const PACE = { walk: 1.65, jog: 3.9, sprint: 5.9 } as const;
export const BODY = 0.34;
/** A little less, for what is only touched. */
const FITS = BODY - 0.02;
/** The longest move that is made without looking at what is around. */
const STRIDE = 0.025;
/** Water up to here can be waded. */
const WADE = -0.45;
/** What can be climbed within the next half metre: a step or a slope, not a cliff. */
const AHEAD = 0.5;
const CLIMB = 0.58;

/** The ground as feet know it. */
export interface Footing {
  height(x: number, z: number): number;
  /** Is this place inside the valley? */
  allowed(x: number, z: number): boolean;
  obstacles: Obstacles;
}

const approach = (from: number, to: number, by: number) =>
  from + Math.sign(to - from) * Math.min(Math.abs(to - from), by);

/** One step on foot, towards a wished velocity. Returns whether the edge of the world was met. */
export function walk(me: Walker, wish: { x: number; z: number }, dt: number, on: Footing): boolean {
  // Starting takes a moment and stopping a little less, so the body seems to weigh.
  const wanted = Math.hypot(wish.x, wish.z);
  const push = (wanted > 0.01 ? 17 : 24) * dt;
  const gap = Math.hypot(wish.x - me.vx, wish.z - me.vz);
  const share = gap > push ? push / gap : 1;
  me.vx += (wish.x - me.vx) * share;
  me.vz += (wish.z - me.vz) * share;

  let edge = false;
  const go = (dx: number, dz: number): boolean => {
    const [x, z] = [me.x + dx, me.z + dz];
    if (!on.allowed(x, z)) {
      edge = true;
      return false;
    }
    const there = on.height(x, z);
    const run = Math.hypot(dx, dz);
    const here = on.height(me.x, me.z);
    if (there < WADE && there < here) return false;
    if (run < 1e-6) return true;
    const [ax, az] = [(dx / run) * AHEAD, (dz / run) * AHEAD];
    if (on.height(me.x + ax, me.z + az) - here > CLIMB) return false;
    [me.x, me.z] = [x, z];
    return true;
  };
  const { obstacles } = on;
  // By the height of each place and not by where it comes from: what was a step going up may be
  // a wall coming down, and the body would already be inside.
  const feet = (x: number, z: number) => Math.min(me.y, on.height(x, z));
  const fits = (x: number, z: number) => obstacles.free(x, z, FITS, feet(x, z));
  // Little by little: in one go, whoever runs would jump over the neck of a dead end.
  const parts = Math.max(1, Math.ceil((Math.hypot(me.vx, me.vz) * dt) / STRIDE));
  for (let part = 0; part < parts; part++) {
    const from = { x: me.x, z: me.z };
    const [dx, dz] = [(me.vx * dt) / parts, (me.vz * dt) / parts];
    // Along what stops them, when they cannot go straight.
    if ((dx || dz) && !go(dx, dz) && !go(dx, 0) && !go(0, dz)) me.vx = me.vz = 0;

    const out = obstacles.push(me.x, me.z, BODY, feet(me.x, me.z));
    // Never squeezed between two things: whoever goes in there would not come out.
    if (fits(out.x, out.z) || !fits(from.x, from.z)) {
      if (on.allowed(out.x, out.z)) [me.x, me.z] = [out.x, out.z];
    } else {
      [me.x, me.z] = [from.x, from.z];
      me.vx = me.vz = 0;
    }
  }

  const speed = Math.hypot(me.vx, me.vz);
  if (speed > 0.25) face(me, heading(me.vx, me.vz), 11, dt);
  // Steps and stones are climbed quickly but not at once.
  const floor = on.height(me.x, me.z);
  me.y =
    Math.abs(floor - me.y) > 3
      ? floor
      : approach(me.y, floor, (Math.abs(floor - me.y) * 14 + 0.4) * dt);
  return edge;
}

/** Turns someone towards a heading, quicker when it is far. */
export function face(me: { yaw: number }, to: number, quick: number, dt: number) {
  me.yaw += turnTo(me.yaw, to) * (1 - Math.exp(-quick * dt));
}
