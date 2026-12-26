import type { PlaceId } from '../game/places';
import { SITES, ground } from './terrain';

type Point = [x: number, y: number, z: number];

export interface Shot {
  from: Point;
  to: Point;
}

/** Metres from the thing itself: back and aside, how high the camera is, and how high it looks. */
const FRAMING: Record<PlaceId, { back: number; aside: number; up: number; look: number }> = {
  forest: { back: 31, aside: 9, up: 7.5, look: 9 },
  archive: { back: 33, aside: -10, up: 6.5, look: 9.5 },
  tower: { back: 32, aside: -8, up: 7, look: 11 },
  golems: { back: 31, aside: 11, up: 5, look: 8 },
  forge: { back: 24, aside: 9, up: 6.5, look: 5 },
  village: { back: 7, aside: 14, up: 5, look: 2.6 },
  hall: { back: 28, aside: 0, up: 7, look: 4.5 },
  summit: { back: 25, aside: -3, up: 6.5, look: 11 },
};

/** Where the camera stands to show each place, always clear of the ground. */
export function shotOf(id: PlaceId): Shot {
  const { at, stop } = SITES[id];
  const { back, aside, up, look } = FRAMING[id];
  const far = Math.hypot(stop[0] - at[0], stop[1] - at[1]);
  const [dx, dz] = [(stop[0] - at[0]) / far, (stop[1] - at[1]) / far];
  const [x, z] = [at[0] + dx * back - dz * aside, at[1] + dz * back + dx * aside];
  const floor = ground(...at);
  return {
    from: [x, Math.max(floor + up, ground(x, z) + 2.4), z],
    to: [at[0], floor + look, at[1]],
  };
}

/** Way the traveller faces when he stops in front of a place: 0 is north, a quarter turn east. */
export function facing(id: PlaceId): number {
  const { at, stop } = SITES[id];
  return Math.atan2(at[0] - stop[0], -(at[1] - stop[1]));
}
