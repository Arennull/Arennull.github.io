import art from '../art/wanderer.txt?raw';
import type { CellLayer, Rgb } from '../engine/CellLayer';
import { mirror, parseArt, type Drawing } from '../engine/sprite';
import { BRIDGE, BRIDGE_Z, START, footing, riverX, walkable, type Spot } from './terrain';
import type { View } from './View';

const FRAMES = parseArt(art);
const frames = (pose: string): Drawing[] => [0, 1, 0, 2].map((i) => FRAMES[`${pose}-${i}`]!);
const BACK = frames('back');
const FRONT = frames('front');
const RIGHT = frames('side');
const LEFT = RIGHT.map(mirror);

const PALETTE: Record<string, Rgb> = {
  c: [0.5, 0.86, 0.62],
  d: [0.2, 0.26, 0.26],
  s: [0.95, 0.78, 0.6],
  b: [0.6, 0.42, 0.28],
  w: [0.9, 0.66, 0.4],
};
const LAMP: Rgb = [1, 0.88, 0.5];

const SPEED = 9;
const FRAMES_PER_METRE = 0.8;
const ARRIVED = 0.6;
/** How far to turn aside when something is in the way, from the straightest. */
const DETOURS = [0, 0.4, 0.8, 1.25, 1.65];
/** Steering by hand he slides along things, but never turns away from where he is told. */
const HAND_DETOURS = DETOURS.slice(0, 4);
/** Seconds without getting any closer before he gives up. */
const PATIENCE = 1.2;

const eastBank = ([x, z]: Spot) => x > riverX(z);

/** The way to a point: straight, or over the bridge when the river lies between. */
export function wayTo(from: Spot, to: Spot): Spot[] {
  if (eastBank(from) === eastBank(to)) return [to];
  const west: Spot = [BRIDGE[0] - 13, BRIDGE_Z];
  const east: Spot = [BRIDGE[0] + 13, BRIDGE_Z];
  return eastBank(to) ? [west, east, to] : [east, west, to];
}

const START_HEADING = Math.PI / 4;

/** The traveller the visitor guides. */
export class Wanderer {
  x = START[0];
  z = START[1];
  /** Direction of travel, in radians: 0 looks north, a quarter turn looks east. */
  heading = START_HEADING;
  moving = false;
  private way: Spot[] = [];
  private walked = 0;
  private stuck = 0;
  private closest = Infinity;
  /** The side he last went round something: keeping it avoids dithering in front. */
  private side = 1;

  get y() {
    return footing(this.x, this.z);
  }

  goTo(spot: Spot) {
    this.way = wayTo([this.x, this.z], spot);
    this.stuck = 0;
    this.closest = Infinity;
  }

  /** Back to where the tale begins. */
  reset() {
    [this.x, this.z] = START;
    this.heading = START_HEADING;
    this.halt();
  }

  halt() {
    this.way = [];
  }

  /** `push` is the direction asked for by hand, if any; it overrides the way. */
  update(push: Spot | null, dt: number) {
    let [dx, dz] = push ?? [0, 0];
    if (push) this.halt();
    const next = this.way[0];
    if (next) {
      [dx, dz] = [next[0] - this.x, next[1] - this.z];
      if (Math.hypot(dx, dz) < ARRIVED) {
        this.way.shift();
        this.closest = Infinity;
        return;
      }
    }
    const length = Math.hypot(dx, dz);
    this.moving = false;
    if (length < 1e-3) return;

    const wanted = Math.atan2(dx, -dz);
    const step = Math.min(SPEED * dt, next ? length : Infinity);
    const turns = (push ? HAND_DETOURS : DETOURS).flatMap((t) => [t * this.side, -t * this.side]);
    for (const turn of turns) {
      const heading = wanted + turn;
      const x = this.x + Math.sin(heading) * step;
      const z = this.z - Math.cos(heading) * step;
      if (!walkable(x, z)) continue;
      this.x = x;
      this.z = z;
      this.heading = heading;
      this.walked += step;
      this.moving = true;
      if (turn !== 0) this.side = Math.sign(turn);
      break;
    }
    if (!next) return;
    const left = Math.hypot(next[0] - this.x, next[1] - this.z);
    this.stuck = left < this.closest - 1e-3 ? 0 : this.stuck + dt;
    this.closest = Math.min(this.closest, left);
    if (this.stuck > PATIENCE) this.halt();
  }

  /** `yaw` is where the camera looks, in the same radians as the heading. */
  draw(layer: CellLayer, view: View, yaw: number, time: number) {
    const foot = view.project(this.x, this.y, this.z);
    if (!foot) return;
    const seen = Math.atan2(Math.sin(this.heading - yaw), Math.cos(this.heading - yaw));
    const turn = Math.abs(seen);
    const pose = turn < 0.7 ? BACK : turn > 2.45 ? FRONT : seen > 0 ? RIGHT : LEFT;
    const frame = this.moving ? Math.floor(this.walked * FRAMES_PER_METRE) % pose.length : 0;
    const drawing = pose[frame]!;
    const flicker = 0.85 + 0.15 * Math.sin(time * 7) * Math.sin(time * 3.1);
    layer.draw(
      drawing,
      Math.round(foot.col - drawing.width / 2),
      Math.round(foot.row) - drawing.height + 1,
      { ...PALETTE, '*': LAMP.map((v) => v * flicker) as unknown as Rgb },
      { depth: Math.max(0.001, foot.depth - 0.005), paper: 0 },
    );
    // The lamp on the staff is the only part of him that shines.
    const row = drawing.tint.findIndex((r) => r.includes('*'));
    const col = drawing.tint[row]!.indexOf('*');
    layer.char(
      Math.round(foot.col - drawing.width / 2) + col,
      Math.round(foot.row) - drawing.height + 1 + row,
      '*',
      LAMP,
      { depth: Math.max(0.001, foot.depth - 0.006), glow: flicker, paper: 0.4 },
    );
  }
}
