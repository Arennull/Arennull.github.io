import type { PlaceId } from '../game/places';

/** The shape of the valley. North is -z, east is +x, and heights are in metres. */

export type Spot = readonly [x: number, z: number];

/** The world is a square from -HALF to HALF. */
export const HALF = 230;
export const WATER_LEVEL = 0;

export const VILLAGE: Spot = [-34, 44];
/** Houses of the village: where they stand, how they are turned and how big they are. */
export const HOUSES = [
  { x: VILLAGE[0] - 9, z: VILLAGE[1] - 3, turn: 0.5, size: 1.1 },
  { x: VILLAGE[0] - 3, z: VILLAGE[1] - 10, turn: 0.1, size: 1 },
  { x: VILLAGE[0] + 7, z: VILLAGE[1] - 9, turn: -0.5, size: 0.95 },
  { x: VILLAGE[0] - 10, z: VILLAGE[1] + 7, turn: 1.2, size: 1 },
  { x: VILLAGE[0] + 1, z: VILLAGE[1] + 9, turn: 2.9, size: 1.15 },
];
export const START: Spot = [-20, 34];
export const BEACON: Spot = [46, -34];

/** Where each thing stands, and where the traveller stops to look at it. */
export const SITES: Record<PlaceId, { at: Spot; stop: Spot }> = {
  village: { at: [-29, 41], stop: [-26, 38] },
  forest: { at: [-64, -24], stop: [-62, -13] },
  archive: { at: [-52, -96], stop: [-52, -84] },
  tower: { at: [64, 46], stop: [55, 40] },
  golems: { at: [66, -92], stop: [62, -80] },
  forge: { at: [-60, 104], stop: [-60, 94] },
  hall: { at: [38, 96], stop: [40, 85] },
  summit: { at: BEACON, stop: [42, -28] },
};
/** Where the road crosses the river. */
export const BRIDGE_Z = 14;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const smoothstep = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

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

function layered(x: number, z: number, octaves: number, shape: (n: number) => number): number {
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

export const riverX = (z: number) => 12 * Math.sin(z * 0.027 + 0.6) + 5 * Math.sin(z * 0.061 + 2);

export const BRIDGE: Spot = [riverX(BRIDGE_Z), BRIDGE_Z];
export const BRIDGE_HEIGHT = 1.9;
const BRIDGE_REACH = 11;
const BRIDGE_HALF_WIDTH = 1.9;

/** Paths of the kingdom. The first one is the road from the village to the great beacon. */
export const ROADS: Spot[][] = [
  [
    VILLAGE,
    START,
    [BRIDGE[0] - 13, BRIDGE_Z],
    [BRIDGE[0] + 13, BRIDGE_Z],
    [30, 0],
    [26, -20],
    [36, -30],
    BEACON,
  ],
  [VILLAGE, [-52, 24], [-58, 4], SITES.forest.stop, [-54, -28], [-58, -56], SITES.archive.stop],
  [VILLAGE, [-46, 62], [-62, 78], SITES.forge.stop],
  [[BRIDGE[0] + 13, BRIDGE_Z], [42, 26], SITES.tower.stop, [54, 62], SITES.hall.stop],
  [[26, -20], [28, -46], [50, -66], SITES.golems.stop],
];
/** The same paths, as straight stretches. */
export const STRETCHES: [Spot, Spot][] = ROADS.flatMap((road) =>
  road.slice(1).map((to, i): [Spot, Spot] => [road[i]!, to]),
);

/** Distance from a point to the road. */
export function roadDistance(x: number, z: number): number {
  let best = Infinity;
  for (const [[ax, az], [bx, bz]] of STRETCHES) {
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

const flatten = (
  h: number,
  to: number,
  x: number,
  z: number,
  at: Spot,
  near: number,
  far: number,
) => mix(to, h, smoothstep(near, far, Math.hypot(x - at[0], z - at[1])));

/** The ground as it would be if nobody had built on it. */
function wild(x: number, z: number): number {
  let h = 2.2 + 5.5 * layered(x * 0.022, z * 0.022, 3, soft);

  // Mountains close the valley on every side, highest to the north.
  const north = smoothstep(-70, -190, z);
  const rim = Math.max(smoothstep(62, 165, Math.abs(x)), north, smoothstep(95, 200, z) * 0.6);
  const peaks = layered(x * 0.0125 + 4.2, z * 0.0125 + 1.7, 5, ridge);
  h += rim * (14 + peaks * (88 + 34 * north));

  // The hill of the beacon.
  const hill = Math.hypot(x - BEACON[0], z - BEACON[1]);
  h += 16 * Math.exp(-((hill / 27) ** 2));
  h = flatten(h, 21, x, z, BEACON, 4, 24);
  return flatten(h, 4.4, x, z, VILLAGE, 13, 27);
}

/** Terraces under what stands in the valley, at the height the ground has there. */
const TERRACES = (['forest', 'archive', 'tower', 'golems', 'forge', 'hall'] as const).map((id) => {
  const { at, stop } = SITES[id];
  const middle: Spot = [(at[0] + stop[0]) / 2, (at[1] + stop[1]) / 2];
  return { middle, height: Math.max(3, wild(...middle)) };
});

/** Height of the ground. */
export function ground(x: number, z: number): number {
  let h = wild(x, z);
  for (const { middle, height } of TERRACES) h = flatten(h, height, x, z, middle, 10, 24);

  // The river cuts through everything else.
  const bank = Math.abs(x - riverX(z));
  return mix(-2.6, h, smoothstep(4.5, 17, bank));
}

const onBridge = (x: number, z: number) =>
  Math.abs(x - BRIDGE[0]) < BRIDGE_REACH && Math.abs(z - BRIDGE_Z) < BRIDGE_HALF_WIDTH;

/** Height at which someone stands: the ground, or the bridge over the river. */
export function footing(x: number, z: number): number {
  return onBridge(x, z) ? Math.max(BRIDGE_HEIGHT, ground(x, z)) : ground(x, z);
}

/** Round things nobody can walk through: x, z and radius. */
const OBSTACLES: [number, number, number][] = [
  [...BEACON, 2.4],
  ...HOUSES.map((h): [number, number, number] => [h.x, h.z, 2.9 * h.size]),
  [...SITES.forest.at, 3],
  ...[-9, -4.5, 0, 4.5, 9].map((dx): [number, number, number] => [
    SITES.archive.at[0] + dx,
    SITES.archive.at[1] - 1,
    3.4,
  ]),
  [...SITES.tower.at, 4],
  [...SITES.golems.at, 5.5],
  [...SITES.forge.at, 5],
];

const MAX_SLOPE = 1.35;
/** Shallow water can be waded, up to here. */
const WADE = WATER_LEVEL + 0.15;
const EDGE = 150;

export function slope(x: number, z: number): number {
  const d = 0.8;
  return Math.hypot(
    (ground(x + d, z) - ground(x - d, z)) / (2 * d),
    (ground(x, z + d) - ground(x, z - d)) / (2 * d),
  );
}

export function walkable(x: number, z: number): boolean {
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return false;
  if (onBridge(x, z)) return true;
  if (OBSTACLES.some(([ox, oz, radius]) => Math.hypot(x - ox, z - oz) < radius)) return false;
  return ground(x, z) > WADE && slope(x, z) < MAX_SLOPE;
}

/** The summit nearest to a point: climbs uphill until there is nowhere higher. */
export function summitNear(x: number, z: number): [number, number, number] {
  let step = 8;
  let height = ground(x, z);
  while (step > 0.5) {
    let moved = false;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [nx, nz] = [x + dx * step, z + dz * step];
      if (Math.abs(nx) > HALF || Math.abs(nz) > HALF) continue;
      const next = ground(nx, nz);
      if (next > height) {
        [x, z, height, moved] = [nx, nz, next, true];
      }
    }
    if (!moved) step /= 2;
  }
  return [x, height, z];
}

/** Far beacons that answer, in the order the fire reaches them. */
export const CHAIN: [number, number, number][] = (
  [
    [143, -95],
    [86, -170],
    [33, -199],
    [-115, -182],
    [-146, -98],
  ] as Spot[]
).map(([x, z]) => summitNear(x, z));
