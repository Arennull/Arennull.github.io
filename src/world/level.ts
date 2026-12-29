import { seeded } from '../lib/random';
import type { Spot } from '../lib/types';
import type { LoafId, NpcId, RubbingId } from '../game/story';
import { fromBox, type Box, type Circle } from './obstacles';
import {
  BRIDGE,
  FORK,
  GROVE,
  layered,
  LOOKOUT,
  noise,
  REACH,
  riverDistance,
  riverHalf,
  roadDistance,
  RUINS,
  slope,
  smoothstep,
  VILLAGE,
} from './terrain';

/** Where everything is. Fronts look at (sin turn, cos turn): 0 is south, π/2 is east. */

export type StructureId =
  | 'house_a'
  | 'house_b'
  | 'house_c'
  | 'workshop'
  | 'bridge'
  | 'ruins'
  | 'beacon'
  | 'standing_stone_a'
  | 'standing_stone_b'
  | 'standing_stone_c'
  | 'well'
  | 'signpost'
  | 'bench_lookout'
  | 'stall'
  | 'fence'
  | 'wall_low'
  | 'cart';

export interface Placed {
  model: StructureId;
  x: number;
  z: number;
  turn: number;
  /** Height of its base, when it is not the ground's. */
  y?: number;
}

const HALF_PI = Math.PI / 2;
export const WORKSHOP: Placed = { model: 'workshop', x: 15.5, z: 45, turn: -HALF_PI + 0.08 };

/** Segments of a fence or a wall, end to end along a line. */
function row(model: 'fence' | 'wall_low', length: number, line: readonly Spot[]): Placed[] {
  return line.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = line[i]!;
    const far = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(far / length));
    const turn = Math.atan2(-(bz - az), bx - ax);
    return Array.from({ length: n }, (_, k) => {
      const t = (k + 0.5) / n;
      return { model, x: ax + (bx - ax) * t, z: az + (bz - az) * t, turn };
    });
  });
}

export const STRUCTURES: readonly Placed[] = [
  WORKSHOP,
  { model: 'house_a', x: -11.5, z: 56, turn: HALF_PI - 0.18 },
  { model: 'house_b', x: -12, z: 41.5, turn: HALF_PI + 0.12 },
  { model: 'house_c', x: 16.5, z: 60, turn: -HALF_PI - 0.25 },
  { model: 'house_b', x: -1.5, z: 73.5, turn: 0.42 },
  { model: 'bridge', x: BRIDGE[0], z: BRIDGE[1], turn: 0, y: 0 },
  { model: 'ruins', x: RUINS[0], z: RUINS[1], turn: 0 },
  { model: 'beacon', x: RUINS[0], z: RUINS[1] - 10.6, turn: 0 },
  { model: 'standing_stone_a', x: 6.6, z: 22.4, turn: -0.75 },
  { model: 'standing_stone_b', x: GROVE[0] - 3.2, z: GROVE[1] - 1.6, turn: 1.1 },
  { model: 'standing_stone_c', x: LOOKOUT[0] + 2.4, z: LOOKOUT[1] - 3.4, turn: -0.6 },
  { model: 'well', x: -2.8, z: 47.5, turn: 0.3 },
  { model: 'stall', x: 8.6, z: 53.4, turn: -1.9 },
  { model: 'cart', x: -4.6, z: 64.2, turn: 0.9 },
  { model: 'signpost', x: FORK[0] + 3.1, z: FORK[1] + 1.8, turn: 0.25 },
  { model: 'bench_lookout', x: LOOKOUT[0] + 1.5, z: LOOKOUT[1] + 2.6, turn: HALF_PI },
  ...row('fence', 2, [
    [-7, 34],
    [-13, 33],
    [-19, 36],
  ]),
  ...row('fence', 2, [
    [9.6, 72],
    [13.2, 66.5],
  ]),
  ...row('wall_low', 3, [
    [9, 79],
    [17, 81.5],
    [21, 88],
  ]),
  ...row('wall_low', 3, [
    [8, 34],
    [14, 35.5],
    [21, 36],
  ]),
  ...row('wall_low', 3, [
    [-1, -57],
    [2.4, -63],
  ]),
];

/** Inside the workshop: from its middle, across and towards the door. */
export const inWorkshop = (u: number, v: number) => fromBox(WORKSHOP, u, v);
export const WORKSHOP_ROOM = { w: 8, d: 6, ceiling: 3.6 } as const;
export const WORKSHOP_DOOR = inWorkshop(0, WORKSHOP_ROOM.d / 2);
/** The doors of the neighbours, which stay shut but are lived behind. */
export const HOME_DOORS: readonly { x: number; z: number }[] = STRUCTURES.flatMap((house) => {
  if (house.model === 'house_a') return [fromBox(house, 0, 3)];
  if (house.model === 'house_c') return [fromBox(house, -1.55, 3)];
  return house.model === 'house_b' ? [fromBox(house, -3, 2.8)] : [];
});

export const NPCS: Record<NpcId, { x: number; z: number; yaw: number }> = {
  // Headings: 0 is north and it grows to the east.
  mara: { x: 4.9, z: 25.4, yaw: Math.PI + 0.5 },
  edric: { ...inWorkshop(1.2, -0.9), yaw: -1.2 },
};

export const SENTINEL = { x: RUINS[0], z: RUINS[1] - 3.2, yaw: Math.PI, radius: 8.6 } as const;
/** Where someone who falls wakes up. */
export const WAKE = { x: RUINS[0] - 0.6, z: RUINS[1] + 17, yaw: 0 } as const;
export const ALTAR: Spot = [RUINS[0], RUINS[1] - 9.4];

export type LookId = 'signpost' | 'well' | 'bench' | 'cart';
export type ThingId =
  | { kind: 'talk'; id: NpcId }
  | { kind: 'rub'; id: RubbingId }
  | { kind: 'loaf'; id: LoafId }
  | { kind: 'look'; id: LookId }
  | { kind: 'sentinel' }
  | { kind: 'stone' }
  | { kind: 'altar' };
export type Thing = ThingId & { x: number; z: number; reach: number; height: number };

/** Everything that answers when it is spoken to or touched, and does not move. */
export const THINGS: readonly Thing[] = [
  { kind: 'talk', id: 'mara', ...NPCS.mara, reach: 2.6, height: 1.9 },
  { kind: 'talk', id: 'edric', ...NPCS.edric, reach: 2.4, height: 1.95 },
  { kind: 'rub', id: 'bridge', x: 6.6, z: 22.4, reach: 2.3, height: 1.5 },
  { kind: 'rub', id: 'grove', x: GROVE[0] - 3.2, z: GROVE[1] - 1.6, reach: 2.4, height: 1.5 },
  { kind: 'rub', id: 'lookout', x: LOOKOUT[0] + 2.4, z: LOOKOUT[1] - 3.4, reach: 2.4, height: 1.5 },
  { kind: 'loaf', id: 'market', x: 8.6, z: 53.4, reach: 2.2, height: 1.1 },
  { kind: 'loaf', id: 'workshop', ...inWorkshop(-2.6, 0.9), reach: 1.8, height: 1 },
  { kind: 'look', id: 'signpost', x: FORK[0] + 3.1, z: FORK[1] + 1.8, reach: 2.2, height: 1.7 },
  { kind: 'look', id: 'well', x: -2.8, z: 47.5, reach: 2.4, height: 1.2 },
  { kind: 'look', id: 'bench', x: LOOKOUT[0] + 1.5, z: LOOKOUT[1] + 2.6, reach: 2.2, height: 0.9 },
  { kind: 'look', id: 'cart', x: -4.6, z: 64.2, reach: 2.6, height: 1.2 },
];

export type Zone = 'road' | 'village' | 'workshop' | 'river' | 'grove' | 'lookout' | 'ruins';

export function zoneAt(x: number, z: number): Zone {
  const { u, v } = {
    u: (x - WORKSHOP.x) * Math.cos(WORKSHOP.turn) - (z - WORKSHOP.z) * Math.sin(WORKSHOP.turn),
    v: (x - WORKSHOP.x) * Math.sin(WORKSHOP.turn) + (z - WORKSHOP.z) * Math.cos(WORKSHOP.turn),
  };
  if (Math.abs(u) < WORKSHOP_ROOM.w / 2 && Math.abs(v) < WORKSHOP_ROOM.d / 2) return 'workshop';
  const near = (at: Spot, r: number) => Math.hypot(x - at[0], z - at[1]) < r;
  if (near(RUINS, 16)) return 'ruins';
  if (near(LOOKOUT, 13)) return 'lookout';
  if (near(GROVE, 24)) return 'grove';
  if (near(BRIDGE, 17)) return 'river';
  return near(VILLAGE, 25) ? 'village' : 'road';
}

export type Surface = 'grass' | 'earth' | 'mud' | 'stone' | 'wood' | 'water';

export function surfaceAt(x: number, z: number, ground: number, bridge: boolean): Surface {
  if (bridge) return 'stone';
  if (ground < 0.02) return 'water';
  const zone = zoneAt(x, z);
  if (zone === 'workshop') return 'stone';
  if (Math.hypot(x - RUINS[0], z - RUINS[1]) < 11) return 'stone';
  if (riverDistance(x, z) < riverHalf(x) + 2.5) return 'mud';
  return roadDistance(x, z) < 1.7 ? 'earth' : 'grass';
}

export type PlantId =
  | 'pine_a'
  | 'pine_b'
  | 'pine_c'
  | 'bare'
  | 'twisted'
  | 'bush'
  | 'bush_flowers'
  | 'fern'
  | 'rock_a'
  | 'rock_b'
  | 'rock_c';
export interface Plant {
  model: PlantId;
  x: number;
  z: number;
  turn: number;
  size: number;
}

/** Radius of the trunk or the stone, for a plant of size 1. Zero can be walked through. */
export const THICK: Record<PlantId, number> = {
  pine_a: 0.36,
  pine_b: 0.32,
  pine_c: 0.4,
  bare: 0.42,
  twisted: 0.75,
  bush: 0,
  bush_flowers: 0,
  fern: 0,
  rock_a: 1.35,
  rock_b: 1.25,
  rock_c: 1.3,
};

/** Is there room for something this wide, away from what matters? */
export function isFree(x: number, z: number, wide: number): boolean {
  if (roadDistance(x, z) < 1.9 + wide) return false;
  if (riverDistance(x, z) < riverHalf(x) + 1.2 + wide) return false;
  if (Math.hypot(x - RUINS[0], z - RUINS[1]) < 14.5 + wide) return false;
  // Keeps the views: the lookout to the east, and the start over the village.
  if (Math.hypot(x - LOOKOUT[0], z - LOOKOUT[1]) < 7 + wide) return false;
  if (x > LOOKOUT[0] && Math.abs(z - LOOKOUT[1]) < 26) return false;
  return STRUCTURES.every(({ model, ...at }) => {
    const clear = model === 'fence' || model === 'wall_low' ? 1.2 : model === 'workshop' ? 7.5 : 6;
    if (model === 'bridge' || model === 'ruins' || model === 'beacon') return true;
    const small = model.startsWith('standing') || model === 'signpost' || model === 'bench_lookout';
    return Math.hypot(x - at.x, z - at.z) > (small ? 2 : clear) + wide * 0.6;
  });
}

/** How much of a wood this place is, from 0 to 1. */
export function woodland(x: number, z: number): number {
  const grove = 1 - smoothstep(16, 34, Math.hypot(x - GROVE[0], z - GROVE[1]));
  const patches = smoothstep(
    0.5,
    0.66,
    layered(x * 0.03 + 9, z * 0.03 - 4, 2, (n) => n),
  );
  const rim = smoothstep(62, 92, Math.max(Math.abs(x), Math.abs(z)));
  const village = smoothstep(24, 34, Math.hypot(x - VILLAGE[0], z - VILLAGE[1]));
  const hill = smoothstep(17, 30, Math.hypot(x - RUINS[0], z - RUINS[1]));
  return Math.max(grove, patches * 0.75, rim * 0.8) * village * hill;
}

export function growPlants(): Plant[] {
  const next = seeded(4171);
  const out: Plant[] = [];
  const cells = new Map<string, Plant[]>();
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const roomy = (x: number, z: number, gap: number) => {
    const [cx, cz] = [Math.floor(x / 6), Math.floor(z / 6)];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const p of cells.get(`${cx + i},${cz + j}`) ?? [])
          if (Math.hypot(p.x - x, p.z - z) < gap) return false;
    return true;
  };
  const plant = (model: PlantId, x: number, z: number, size: number) => {
    const p = { model, x, z, turn: next() * Math.PI * 2, size };
    const id = `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
    cells.set(id, [...(cells.get(id) ?? []), p]);
    out.push(p);
  };
  const span = REACH + 46;
  const spot = () => [(next() * 2 - 1) * span, (next() * 2 - 1) * span] as const;

  // One great twisted tree watches over the grove, and another over the village.
  plant('twisted', GROVE[0] - 8, GROVE[1] - 9, 0.95);
  plant('twisted', -19, 50, 0.7);

  for (let tries = 0, planted = 0; tries < 9000 && planted < 560; tries++) {
    const [x, z] = spot();
    const wood = woodland(x, z);
    if (next() > wood || !isFree(x, z, 1.6) || slope(x, z) > 1.1) continue;
    if (!roomy(x, z, 3.4 - wood)) continue;
    // Pines climb; broad leaves keep to the low ground. A dead tree now and then.
    const pine = next() < 0.18 + smoothstep(48, 92, Math.max(-x, -z)) * 0.75;
    const model = next() < 0.045 ? 'bare' : pick(PINES);
    // The broad trees have died standing, or firs have taken their place.
    const fate = Math.abs(x * 13.7 + z * 5.3) % 1;
    const now = pine ? model : fate < 0.6 ? 'bare' : PINES[Math.floor(fate * 97) % 3]!;
    plant(now, x, z, (pine ? 0.95 : 0.8) + next() * 0.75);
    planted++;
  }
  for (let tries = 0, planted = 0; tries < 6000 && planted < 420; tries++) {
    const [x, z] = spot();
    const wood = woodland(x, z);
    if (next() > 0.12 + wood || !isFree(x, z, 0.4) || slope(x, z) > 0.9) continue;
    if (!roomy(x, z, 1.5)) continue;
    plant(
      next() < 0.35 + wood * 0.35 ? 'fern' : next() < 0.3 ? 'bush_flowers' : 'bush',
      x,
      z,
      0.55 + next() * 0.6,
    );
    planted++;
  }
  for (let tries = 0, planted = 0; tries < 5000 && planted < 150; tries++) {
    const [x, z] = spot();
    const steep = slope(x, z);
    const shore = riverDistance(x, z) - riverHalf(x);
    const wanted = Math.max(smoothstep(0.35, 0.9, steep), shore > 0 && shore < 3 ? 0.5 : 0, 0.06);
    if (next() > wanted || shore < 0.2 || roadDistance(x, z) < 3 || !roomy(x, z, 2.6)) continue;
    if (
      Math.hypot(x - RUINS[0], z - RUINS[1]) < 16 ||
      !STRUCTURES.every((s) => Math.hypot(s.x - x, s.z - z) > 6.5)
    )
      continue;
    plant(pick(ROCKS), x, z, 0.35 + next() ** 2 * 1.5);
    planted++;
  }
  return out;
}
const PINES = ['pine_a', 'pine_b', 'pine_c'] as const;
const ROCKS = ['rock_a', 'rock_b', 'rock_c'] as const;

export interface Tuft {
  x: number;
  z: number;
  turn: number;
  size: number;
  /** 0 is meadow grass, 1 dry wisps. */
  kind: 0 | 1;
}

/** Grass by the square: near ones are drawn thick, far ones not at all. */
export function growGrass(cx: number, cz: number, side: number, density: number): Tuft[] {
  const next = seeded((cx + 97) * 7919 + (cz + 131) * 104729);
  const out: Tuft[] = [];
  const n = Math.round(side * side * density);
  for (let i = 0; i < n; i++) {
    const [x, z] = [cx + next() * side, cz + next() * side];
    const [turn, size, kind] = [next() * Math.PI * 2, next(), next()];
    const road = roadDistance(x, z);
    // Thinner towards the road and in patches, never a lawn.
    const thick =
      smoothstep(1.1, 2.7, road) * (0.42 + 0.58 * smoothstep(0.32, 0.6, noise(x * 0.16, z * 0.16)));
    if (next() > thick) continue;
    if (riverDistance(x, z) < riverHalf(x) + 0.9) continue;
    if (Math.hypot(x - RUINS[0], z - RUINS[1]) < 11.5 && next() < 0.86) continue;
    if (
      !STRUCTURES.every(
        (s) => s.model === 'ruins' || Math.hypot(s.x - x, s.z - z) > (WIDE[s.model] ?? 0.5),
      )
    )
      continue;
    if (slope(x, z) > 1.05) continue;
    out.push({
      x,
      z,
      turn,
      size: 0.6 + size * 0.75,
      kind: kind < 0.4 * smoothstep(0.45, 0.7, noise(x * 0.07 + 5, z * 0.07)) ? 1 : 0,
    });
  }
  return out;
}
const WIDE: Partial<Record<StructureId, number>> = {
  house_a: 4.4,
  house_b: 4.4,
  house_c: 3.8,
  workshop: 5,
  well: 1.5,
  stall: 1.6,
  bridge: 3,
  beacon: 2.4,
};

/** Trunks and boulders, as something to bump into. */
export const plantCircles = (plants: readonly Plant[], height: (x: number, z: number) => number) =>
  plants
    .filter((p) => THICK[p.model] > 0)
    .map((p): Circle => ({
      x: p.x,
      z: p.z,
      r: THICK[p.model] * p.size,
      top: height(p.x, p.z) + (p.model.startsWith('rock') ? 1.6 * p.size : 6),
    }));

/** Collision shapes of every model, around its own middle. */
export type Shapes = Record<string, { boxes: Box[]; circles: Circle[] }>;

export function structureShapes(shapes: Shapes, height: (x: number, z: number) => number) {
  const boxes: Box[] = [];
  const circles: Circle[] = [];
  for (const at of STRUCTURES) {
    const base = at.y ?? height(at.x, at.z);
    const own = shapes[at.model];
    if (!own) continue;
    for (const b of own.boxes)
      boxes.push({ ...b, ...fromBox(at, b.x, b.z), turn: at.turn + b.turn, top: base + b.top });
    for (const c of own.circles)
      circles.push({ ...c, ...fromBox(at, c.x, c.z), top: base + c.top });
  }
  return { boxes, circles };
}
