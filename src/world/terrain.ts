import type { Spot } from '../lib/types';

/**
 * The shape of Valdabruma, as plain maths: no rendering here. North is -z, east is +x and
 * heights are in metres. The river runs from west to east between the village and the hill.
 */

/** The valley that can be walked goes from -REACH to REACH. Beyond it there is only a view. */
export const REACH = 104;
export const WATER_LEVEL = 0;

export const START: Spot = [12, 93];
export const VILLAGE: Spot = [3, 51];
export const GROVE: Spot = [-46, -33];
export const LOOKOUT: Spot = [64, -28];
export const RUINS: Spot = [-4, -76];
export const FORK: Spot = [2, -19];

const VILLAGE_HEIGHT = 4.2;
const START_HEIGHT = 10.4;
const RUINS_HEIGHT = 24.4;
const LOOKOUT_HEIGHT = 15.5;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const smoothstep = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(x: number, z: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise from 0 to 1. */
export function noise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  return mix(
    mix(hash(ix, iz), hash(ix + 1, iz), u),
    mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), u),
    v,
  );
}

export function layered(
  x: number,
  z: number,
  octaves: number,
  shape: (n: number) => number,
): number {
  let sum = 0;
  let weight = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += shape(noise(x, z)) * weight;
    total += weight;
    weight *= 0.5;
    // Turned a little each time, so the grid of the noise does not show.
    [x, z] = [x * 1.62 - z * 1.18 + 17.3, x * 1.18 + z * 1.62 - 9.1];
  }
  return sum / total;
}

const soft = (n: number) => n;
const ridge = (n: number) => (1 - Math.abs(n * 2 - 1)) ** 2;

/** Middle of the river, and half its width, for each east. */
export const riverZ = (x: number) =>
  1 + 8 * Math.sin(x * 0.024 + 0.4) + 2.6 * Math.sin(x * 0.061 + 1.3);
export const riverHalf = (x: number) => 6 + 1.6 * Math.sin(x * 0.09) + 0.9 * Math.sin(x * 0.23 + 2);
/** Along the river the water is nearer than it looks from the south: its bends lean. */
export const riverDistance = (x: number, z: number) => {
  const slope = 8 * 0.024 * Math.cos(x * 0.024 + 0.4) + 2.6 * 0.061 * Math.cos(x * 0.061 + 1.3);
  return Math.abs(z - riverZ(x)) / Math.hypot(1, slope);
};

/** The bridge: straight from south to north, with a gentle hump. */
export const BRIDGE: Spot = [2, riverZ(2)];
export const BRIDGE_HALF = { length: 12, width: 1.7 };
export const bridgeDeck = (z: number) => {
  const along = (z - BRIDGE[1]) / BRIDGE_HALF.length;
  return 2.05 + 1.05 * (1 - along * along);
};
export const onBridge = (x: number, z: number, margin = 0) =>
  Math.abs(x - BRIDGE[0]) < BRIDGE_HALF.width + margin &&
  Math.abs(z - BRIDGE[1]) < BRIDGE_HALF.length;

const SOUTH_END: Spot = [BRIDGE[0], BRIDGE[1] + BRIDGE_HALF.length + 1];
const NORTH_END: Spot = [BRIDGE[0], BRIDGE[1] - BRIDGE_HALF.length - 1];

/** The road and its branches. The first one is the way of the errand. */
export const ROADS: readonly (readonly Spot[])[] = [
  [
    START,
    [13, 84],
    [6, 74],
    [5, 63],
    VILLAGE,
    [0, 40],
    [3, 28],
    SOUTH_END,
    NORTH_END,
    FORK,
    [-3, -30],
    [6, -41],
    [2, -52],
    [-6, -60],
    RUINS,
  ],
  [FORK, [-10, -21], [-24, -20], [-36, -27], GROVE],
  [FORK, [16, -22], [30, -19], [42, -27], [54, -24], LOOKOUT],
];
const STRETCHES = ROADS.flatMap((road) =>
  road.slice(1).map((to, i): readonly [Spot, Spot] => [road[i]!, to]),
);

/** Distance from a point to the middle of the nearest road. */
export function roadDistance(x: number, z: number): number {
  let best = Infinity;
  for (const [[ax, az], [bx, bz]] of STRETCHES) {
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Levels the ground round a place: flat up to `near`, untouched from `far` on. */
function level(h: number, to: number, x: number, z: number, at: Spot, near: number, far: number) {
  return mix(to, h, smoothstep(near, far, Math.hypot(x - at[0], z - at[1])));
}

/** At both ends of the bridge the road comes up to its stones: no step to stumble on. */
function bridgeheads(h: number, x: number, z: number): number {
  const along = Math.abs(z - BRIDGE[1]) - BRIDGE_HALF.length;
  const across = Math.abs(x - BRIDGE[0]);
  const share =
    smoothstep(-2.5, -0.5, along) *
    (1 - smoothstep(1.5, 7, along)) *
    (1 - smoothstep(BRIDGE_HALF.width + 0.4, 4.2, across));
  return mix(h, 2.02, share);
}

/** Height of the ground, river bed included. */
export function ground(x: number, z: number): number {
  let h = 2.6 + 4.2 * layered(x * 0.02 + 3.1, z * 0.02, 3, soft);
  h += 0.35 * (noise(x * 0.21, z * 0.21) - 0.5);

  // Mountains close the valley, highest to the north. The east stays lower: the lookout
  // needs something to look at.
  const wall = (from: number, to: number, v: number) => smoothstep(from, to, v);
  const rim = Math.max(
    wall(72, 190, -x),
    wall(96, 260, x) * 0.55,
    wall(98, 220, -z),
    wall(92, 230, z) * 0.7,
  );
  h += rim * (18 + layered(x * 0.011 + 4.2, z * 0.011 + 1.7, 5, ridge) * 105);

  h = level(h, START_HEIGHT, x, z, START, 6, 42);
  h = level(h, LOOKOUT_HEIGHT, x, z, LOOKOUT, 7, 34);
  h = level(h, RUINS_HEIGHT, x, z, RUINS, 13, 54);
  h = level(h, VILLAGE_HEIGHT, x, z, VILLAGE, 21, 36);
  h = level(h, 5.4, x, z, GROVE, 7, 22);

  // The river cuts through everything else.
  const away = riverDistance(x, z);
  const half = riverHalf(x);
  // Beyond the valley its banks open wide, instead of a trench through the mountains.
  const open = 11 + Math.max(0, Math.abs(x) - REACH) * 0.9;
  const bank = smoothstep(half * 0.55, half + open, away);
  return bridgeheads(mix(-2.3, Math.max(h, 1.4), bank), x, z);
}

export function slope(x: number, z: number): number {
  const d = 0.75;
  return Math.hypot(
    (ground(x + d, z) - ground(x - d, z)) / (2 * d),
    (ground(x, z + d) - ground(x, z - d)) / (2 * d),
  );
}
