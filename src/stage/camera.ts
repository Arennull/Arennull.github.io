import * as THREE from 'three';
import type { Picture } from '../engine/stage';
import type { Session } from '../game/session';
import { eye as eyeOf } from '../world/boom';
import { ALTAR, NPCS } from '../world/level';
import { BRIDGE, RUINS, VILLAGE } from '../world/terrain';
import type { Valley } from '../world/valley';

interface Spot4 {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export interface Seen {
  me: Spot4;
  foe: { x: number; z: number; yaw: number };
  boom: { x: number; y: number; z: number; length: number };
}
const turn = (from: number, to: number, t: number) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;

/**
 * The game moves in steps of a sixtieth of a second and the screen does not: what is seen
 * lies between the last step and the one before.
 */
export class Late {
  private old: Seen | null = null;
  private last: Seen | null = null;
  private played = -1;

  forget() {
    this.old = this.last = null;
    this.played = -1;
  }

  look(game: Session, { boom, between }: Picture): Seen {
    const { me } = game;
    const foe = game.duel?.foe ?? game.foe;
    const now = (): Seen => ({
      me: { x: me.x, y: me.y, z: me.z, yaw: me.yaw },
      foe: { x: foe.x, z: foe.z, yaw: foe.yaw },
      boom: boom
        ? { x: boom.x, y: boom.y, z: boom.z, length: boom.length }
        : { x: 0, y: 0, z: 0, length: 4 },
    });
    if (!this.last || !this.old) this.last = this.old = now();
    if (game.played !== this.played) {
      const steps = Math.max(1, Math.round((game.played - this.played) * 60));
      const next = now();
      const jumped = Math.hypot(next.me.x - this.last.me.x, next.me.z - this.last.me.z) > 2;
      // With several steps in one picture, only the last one counts.
      this.old = jumped ? next : steps > 1 ? blend(this.last, next, 1 - 1 / steps) : this.last;
      this.last = next;
      this.played = game.played;
    }
    return blend(this.old, this.last, between);
  }
}

function blend(a: Seen, b: Seen, t: number): Seen {
  const mix = (x: number, y: number) => x + (y - x) * t;
  return {
    me: {
      x: mix(a.me.x, b.me.x),
      y: mix(a.me.y, b.me.y),
      z: mix(a.me.z, b.me.z),
      yaw: turn(a.me.yaw, b.me.yaw, t),
    },
    foe: {
      x: mix(a.foe.x, b.foe.x),
      z: mix(a.foe.z, b.foe.z),
      yaw: turn(a.foe.yaw, b.foe.yaw, t),
    },
    boom: {
      x: mix(a.boom.x, b.boom.x),
      y: mix(a.boom.y, b.boom.y),
      z: mix(a.boom.z, b.boom.z),
      length: mix(a.boom.length, b.boom.length),
    },
  };
}

interface Shot {
  from: THREE.Vector3;
  to: THREE.Vector3;
}

/** Where the camera stands from the traveller, and how high it looks. */
const TALK_SHOT = { back: 1.35, side: 0.95, eye: 1.72, aim: 1.3 };
/** The guardian is far taller, and the words take the lower half. */
const GUARDIAN_SHOT = { back: 1.5, side: 2.1, eye: 1.25, aim: 1.05 };

/** Decides where it is looked from: behind the traveller, or wherever the moment asks. */
export class Director {
  /** Metres from the eye to the traveller's head. */
  apart = 10;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  /** How much of the special shot there is, from 0 to 1, and which one it was. */
  private share = 0;
  private shot: Shot | null = null;
  private shotId = '';
  private jolt = 0;
  /** How much of a fight there is, for the camera to stand aside. */
  private fight = 0;
  private mood = '';
  private health = 100;
  /** How far to the side of the traveller it is now. */
  private shoulder = 0;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly valley: Valley,
  ) {}

  /** Another game: what happened in the last one is not felt in this one. */
  forget(game: Session | null) {
    this.mood = game?.duel?.foe.mood ?? '';
    this.health = game?.story.health ?? 100;
    this.jolt = this.fight = 0;
  }

  /** Slowly, over the road, with the village below and the ruins behind. */
  title(time: number, still: boolean) {
    const sway = still ? 0 : Math.sin(time * 0.05);
    const x = 17 + sway * 5;
    const z = 84 + (still ? 0 : Math.cos(time * 0.05) * 2);
    this.from.set(x, this.valley.field.around(x, z) + 5.2, z);
    this.to.set(BRIDGE[0] - 2 + sway * 2, 12.5, BRIDGE[1] - 24);
    this.settle();
  }

  private settle() {
    this.camera.position.copy(this.from);
    this.camera.lookAt(this.to);
    this.camera.updateMatrixWorld(true);
  }

  update(picture: Picture, now: Seen | null) {
    const { game, boom, time, dt, calm, shake } = picture;
    if (!game || !boom || !now) {
      this.share = 0;
      this.shot = null;
      this.title(time, calm);
      return;
    }
    const lens = { ...boom, ...now.boom };
    const at = eyeOf(lens);
    this.from.set(at.x, at.y, at.z);
    this.to.set(lens.x, lens.y, lens.z);
    // A little over the shoulder, so the back does not hide the way.
    const fighting = game.duel && game.duel.foe.mood !== 'fallen' ? 1 : 0;
    this.fight += (fighting - this.fight) * (1 - Math.exp(-2.4 * dt));
    const side = Math.min(0.42 + this.fight * 0.75, now.boom.length * (0.1 + this.fight * 0.2));
    const [rx, rz] = [Math.cos(boom.yaw), Math.sin(boom.yaw)];
    const walled = this.valley.obstacles.solid(at.x + rx * side, at.y, at.z + rz * side, 0.2);
    // Away from a wall at once, and back over the shoulder without hurry.
    this.shoulder +=
      ((walled ? 0 : side) - this.shoulder) * (1 - Math.exp(-(walled ? 16 : 3) * dt));
    const [sx, sz] = [rx * this.shoulder, rz * this.shoulder];
    this.from.x += sx;
    this.from.z += sz;
    this.to.x += sx;
    this.to.z += sz;

    if (this.fight > 0.01) {
      // Both fit: it looks between them, and he seems as tall as he is.
      const { x, z } = now.foe;
      const chest = new THREE.Vector3(x, this.valley.height(x, z) + 1.55, z);
      this.to.lerp(chest, this.fight * 0.5);
      this.from.lerp(this.to, this.fight * 0.14);
    }

    const special = this.special(game, now);
    if (special) this.shot = special;
    const cut = calm ? 1 : 1 - Math.exp(-3.2 * dt);
    this.share += ((special ? 1 : 0) - this.share) * cut;
    if (this.shot && this.share > 0.002) {
      const t = this.share * this.share * (3 - 2 * this.share);
      this.from.lerp(this.shot.from, t);
      this.to.lerp(this.shot.to, t);
    } else {
      this.shot = null;
      this.shotId = '';
    }

    const floor = this.valley.field.around(this.from.x, this.from.z) + 0.3;
    this.from.y = Math.max(this.from.y, floor);

    this.feel(game);
    this.jolt *= Math.exp(-7 * dt);
    if (shake && this.jolt > 0.001) {
      const j = this.jolt;
      this.from.x += Math.sin(time * 61) * j * 0.07;
      this.from.y += Math.sin(time * 53 + 1) * j * 0.08;
      this.to.x += Math.sin(time * 47 + 2) * j * 0.05;
    }
    this.apart = Math.hypot(
      this.from.x - now.me.x,
      this.from.y - now.me.y - 1.5,
      this.from.z - now.me.z,
    );
    this.settle();
  }

  /** Blows are felt in the hand that holds the camera. */
  private feel(game: Session) {
    const mood = game.duel?.foe.mood ?? '';
    if (mood !== this.mood) {
      if (mood === 'strike') this.jolt = game.duel!.foe.blow === 'slam' ? 1.6 : 0.7;
      if (mood === 'fallen') this.jolt = 1.2;
      this.mood = mood;
    }
    if (game.story.health < this.health) this.jolt = Math.max(this.jolt, 1.4);
    this.health = game.story.health;
  }

  private special(game: Session, now: Seen): Shot | null {
    const { scene } = game;
    if (scene.kind === 'talk') {
      if (this.shotId === scene.npc && this.shot) return this.shot;
      this.shotId = scene.npc;
      return this.two(now, NPCS[scene.npc]);
    }
    const { foe, me } = now;
    const facing =
      scene.kind === 'encounter' ||
      scene.kind === 'naming' ||
      (scene.kind === 'read' && Math.hypot(foe.x - me.x, foe.z - me.z) < 4);
    if (facing) {
      if (this.shotId === 'guardian' && this.shot) return this.shot;
      this.shotId = 'guardian';
      return this.two(now, foe, GUARDIAN_SHOT);
    }
    if (scene.kind === 'ritual') {
      this.shotId = 'ritual';
      return this.ritual(scene.time);
    }
    this.shotId = '';
    return null;
  }

  /** The two who talk, from the side where there is room. */
  private two(now: Seen, other: { x: number; z: number }, lens = TALK_SHOT): Shot {
    const { me } = now;
    const { valley } = this;
    const [dx, dz] = [other.x - me.x, other.z - me.z];
    const far = Math.max(0.6, Math.hypot(dx, dz));
    const [ux, uz] = [dx / far, dz / far];
    const base = Math.max(me.y, valley.height(other.x, other.z));
    let best: Shot | null = null;
    let worst = Infinity;
    for (const side of [1, -1]) {
      const from = new THREE.Vector3(
        me.x - ux * lens.back + -uz * side * lens.side,
        base + lens.eye,
        me.z - uz * lens.back + ux * side * lens.side,
      );
      const to = new THREE.Vector3(
        me.x + dx * 0.8 - uz * side * -0.12,
        base + lens.aim,
        me.z + dz * 0.8 + ux * side * -0.12,
      );
      let blocked = 0;
      for (let t = 0; t < 1; t += 0.12) {
        const p = to.clone().lerp(from, t);
        if (valley.obstacles.solid(p.x, p.y, p.z, 0.2)) blocked++;
      }
      if (blocked < worst) [best, worst] = [{ from, to }, blocked];
    }
    return best!;
  }

  /** First the tower that wakes; then, from behind it, the light over the valley. */
  private ritual(time: number): Shot {
    const base = this.valley.height(ALTAR[0], ALTAR[1]);
    const [x, z] = [RUINS[0], RUINS[1] - 10.6];
    if (time < 4.4)
      return {
        from: new THREE.Vector3(x + 5.4 - time * 0.35, base + 1.5 + time * 0.25, z + 8.6),
        to: new THREE.Vector3(x, base + 2.6 + time * 1.15, z),
      };
    const t = time - 4.4;
    return {
      from: new THREE.Vector3(x - 5.2 + t * 0.25, base + 14.6 + t * 0.35, z - 11.5),
      to: new THREE.Vector3(VILLAGE[0] + 2, 4, VILLAGE[1] - 10),
    };
  }
}
