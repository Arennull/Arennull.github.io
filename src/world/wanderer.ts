import { BRIDGE, BRIDGE_Z, START, footing, riverX, walkable, type Spot } from './terrain';

const SPEED = 9;
/** How fast it gets there, per second. */
const EAGERNESS = 7;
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

/** Where the knight is and which way they go: the body is in knight.ts. */
export class Wanderer {
  x = START[0];
  z = START[1];
  /** Direction of travel, in radians: 0 looks north, a quarter turn looks east. */
  heading = START_HEADING;
  moving = false;
  /** Metres walked so far. */
  walked = 0;
  private way: Spot[] = [];
  private speed = 0;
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
    if (length < 1e-3) {
      this.speed = 0;
      return;
    }
    this.speed += (SPEED - this.speed) * Math.min(1, dt * EAGERNESS);

    const wanted = Math.atan2(dx, -dz);
    const step = Math.min(this.speed * dt, next ? length : Infinity);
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
}
