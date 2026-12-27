import type { Obstacles } from './obstacles';

/** The camera behind the traveller. Angles in radians, distances in metres. */
export interface Boom {
  /** Where it looks: 0 is north, and it grows to the east. */
  yaw: number;
  /** Positive looks down. */
  pitch: number;
  /** How far it is now, and how far it would like to be. */
  length: number;
  wanted: number;
  /** What it looks at, a little late behind the traveller. */
  x: number;
  y: number;
  z: number;
}

export const newBoom = (x: number, y: number, z: number, yaw: number): Boom => ({
  yaw,
  pitch: 0.16,
  length: 4.4,
  wanted: 4.4,
  x,
  y: y + 1.55,
  z,
});

export const PITCH = { min: -0.55, max: 1.15 } as const;
export const LENGTH = { min: 1.6, max: 7 } as const;

export function eye(boom: Boom, length = boom.length) {
  const flat = Math.cos(boom.pitch) * length;
  return {
    x: boom.x - Math.sin(boom.yaw) * flat,
    y: boom.y + Math.sin(boom.pitch) * length,
    z: boom.z + Math.cos(boom.yaw) * flat,
  };
}

export interface Air {
  obstacles: Obstacles;
  height(x: number, z: number): number;
  /** Height of the ceiling here, or Infinity in the open. */
  ceiling(x: number, z: number): number;
}

/** Follows the traveller and stays out of walls, ground and ceilings. */
export function follow(boom: Boom, at: { x: number; y: number; z: number }, dt: number, air: Air) {
  const ease = 1 - Math.exp(-14 * dt);
  boom.x += (at.x - boom.x) * ease;
  boom.z += (at.z - boom.z) * ease;
  boom.y += (at.y + 1.55 - boom.y) * (1 - Math.exp(-9 * dt));
  boom.pitch = Math.max(PITCH.min, Math.min(PITCH.max, boom.pitch));
  boom.wanted = Math.max(LENGTH.min, Math.min(LENGTH.max, boom.wanted));

  let free = boom.wanted;
  for (let far = 0.4; far <= boom.wanted; far += 0.2) {
    const p = eye(boom, far);
    if (
      air.obstacles.solid(p.x, p.y, p.z, 0.22) ||
      p.y < air.height(p.x, p.z) + 0.25 ||
      p.y > air.ceiling(p.x, p.z) - 0.2
    ) {
      free = Math.max(0.35, far - 0.25);
      break;
    }
  }
  // In at once, so nothing is ever in the way; out slowly, so it does not jump.
  boom.length =
    free < boom.length ? free : boom.length + (free - boom.length) * (1 - Math.exp(-4 * dt));
}
