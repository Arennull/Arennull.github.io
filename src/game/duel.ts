import type { Spot } from '../lib/types';

/**
 * The fight with the sentinel. Pure and in fixed steps: the world tells it where the
 * traveller is and what they press, and it answers with what happened.
 */

export type Stance = 'ready' | 'attack' | 'block' | 'dodge' | 'hurt' | 'down';
export type Mood = 'rising' | 'stalk' | 'windup' | 'strike' | 'recover' | 'stagger' | 'fallen';
export type Blow = 'cleave' | 'slam';

export interface Fighter {
  stance: Stance;
  /** Seconds in this stance. */
  time: number;
  stamina: number;
  /** Which swing of the pair this is, and whether it has already landed. */
  swing: 0 | 1;
  landed: boolean;
}

export interface Sentinel {
  mood: Mood;
  time: number;
  health: number;
  blow: Blow;
  x: number;
  z: number;
  yaw: number;
  landed: boolean;
}

export interface Duel {
  me: Fighter;
  foe: Sentinel;
  /** Where the sentinel may walk: a circle round the altar. */
  arena: { x: number; z: number; radius: number };
}

export interface DuelInput {
  x: number;
  z: number;
  /** Where the traveller faces. 0 is north, and it grows to the east. */
  yaw: number;
  attack: boolean;
  block: boolean;
  dodge: boolean;
}

export type DuelEvent =
  | { type: 'swing' }
  | { type: 'dodged' }
  | { type: 'hit_foe'; heavy: boolean }
  | { type: 'hurt'; amount: number }
  | { type: 'blocked'; amount: number }
  | { type: 'parried' }
  | { type: 'windup'; blow: Blow }
  | { type: 'strike'; blow: Blow }
  | { type: 'foe_down' }
  | { type: 'me_down' };

export const SENTINEL_HEALTH = 100;
export const FULL_STAMINA = 100;

export const TIMING = {
  attack: 0.62,
  /** When the blade cuts, within the swing. */
  cut: [0.2, 0.36],
  /** From here on, a second swing may follow. */
  chain: 0.4,
  dodge: 0.6,
  /** Nothing touches a traveller who is rolling. */
  untouchable: [0.04, 0.42],
  hurt: 0.45,
  /** A block raised this close to the blow turns it away. */
  parry: 0.22,
  rising: 2.4,
  windup: { cleave: 0.95, slam: 1.25 },
  strike: 0.28,
  recover: { cleave: 1, slam: 1.5 },
  stagger: 1.7,
} as const;

const REACH = 2.5;
const SWING_DAMAGE = [9, 13] as const;
const COST = { attack: 16, dodge: 24, block: 22 };
const REST = 26;
const FOE = {
  speed: 1.75,
  turn: 2.6,
  /** It strikes from this near, and each blow reaches this far. */
  near: 2.7,
  reach: { cleave: 3.3, slam: 2.9 },
  /** Half the angle each blow covers. */
  width: { cleave: 1.15, slam: 0.5 },
  damage: { cleave: 24, slam: 36 },
};
/** What a block lets through. */
const THROUGH = 0.2;

export function newDuel(at: Spot, yaw: number, radius: number): Duel {
  return {
    me: { stance: 'ready', time: 0, stamina: FULL_STAMINA, swing: 0, landed: false },
    foe: {
      mood: 'rising',
      time: 0,
      health: SENTINEL_HEALTH,
      blow: 'cleave',
      x: at[0],
      z: at[1],
      yaw,
      landed: false,
    },
    arena: { x: at[0], z: at[1], radius },
  };
}

/** The shortest way from one heading to another, from -π to π. */
export const turnTo = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const heading = (dx: number, dz: number) => Math.atan2(dx, -dz);

const within = ([from, to]: readonly [number, number], t: number) => t >= from && t <= to;

function take(me: Fighter, stance: Stance) {
  me.stance = stance;
  me.time = 0;
  me.landed = false;
}
function feel(foe: Sentinel, mood: Mood) {
  foe.mood = mood;
  foe.time = 0;
  foe.landed = false;
}

/** Can the traveller walk about freely, as far as the fight is concerned? */
export const canMove = (me: Fighter) => me.stance === 'ready' || me.stance === 'block';

function act({ me, foe }: Duel, input: DuelInput, dt: number, out: DuelEvent[]) {
  me.time += dt;
  const free = me.stance === 'ready' || me.stance === 'block';
  const chained = me.stance === 'attack' && me.swing === 0 && me.time >= TIMING.chain;

  if (input.dodge && (free || chained) && me.stamina >= COST.dodge) {
    me.stamina -= COST.dodge;
    take(me, 'dodge');
    out.push({ type: 'dodged' });
  } else if (input.attack && (free || chained) && me.stamina >= COST.attack) {
    me.stamina -= COST.attack;
    me.swing = chained ? 1 : 0;
    take(me, 'attack');
    out.push({ type: 'swing' });
  } else if (free && input.block !== (me.stance === 'block')) {
    take(me, input.block ? 'block' : 'ready');
  }

  if (me.stance === 'attack') {
    if (
      !me.landed &&
      within(TIMING.cut, me.time) &&
      foe.mood !== 'fallen' &&
      foe.mood !== 'rising'
    ) {
      const [dx, dz] = [foe.x - input.x, foe.z - input.z];
      const facing = Math.abs(turnTo(input.yaw, heading(dx, dz))) < 1.1;
      if (Math.hypot(dx, dz) < REACH && facing) {
        me.landed = true;
        const open = foe.mood === 'stagger';
        foe.health = Math.max(0, foe.health - SWING_DAMAGE[me.swing] * (open ? 1.6 : 1));
        out.push({ type: 'hit_foe', heavy: open });
        if (foe.health === 0) {
          feel(foe, 'fallen');
          out.push({ type: 'foe_down' });
        }
      }
    }
    if (me.time >= TIMING.attack) take(me, 'ready');
  } else if (me.stance === 'dodge' && me.time >= TIMING.dodge) take(me, 'ready');
  else if (me.stance === 'hurt' && me.time >= TIMING.hurt) take(me, 'ready');

  const resting = me.stance === 'ready' ? 1 : me.stance === 'block' ? 0.3 : 0;
  me.stamina = Math.min(FULL_STAMINA, me.stamina + REST * resting * dt);
}

function strike({ me, foe }: Duel, input: DuelInput, out: DuelEvent[]) {
  const [dx, dz] = [input.x - foe.x, input.z - foe.z];
  const caught =
    Math.hypot(dx, dz) < FOE.reach[foe.blow] &&
    Math.abs(turnTo(foe.yaw, heading(dx, dz))) < FOE.width[foe.blow];
  if (!caught || (me.stance === 'dodge' && within(TIMING.untouchable, me.time))) return;
  foe.landed = true;
  const amount = FOE.damage[foe.blow];
  const guarded = me.stance === 'block' && Math.abs(turnTo(input.yaw, heading(-dx, -dz))) < 1.2;
  if (guarded && me.time <= TIMING.parry) {
    feel(foe, 'stagger');
    out.push({ type: 'parried' });
  } else if (guarded && me.stamina >= COST.block) {
    me.stamina -= COST.block;
    out.push({ type: 'blocked', amount: amount * THROUGH });
  } else {
    take(me, 'hurt');
    out.push({ type: 'hurt', amount });
  }
}

function haunt(duel: Duel, input: DuelInput, dt: number, out: DuelEvent[]) {
  const { foe, arena } = duel;
  foe.time += dt;
  const [dx, dz] = [input.x - foe.x, input.z - foe.z];
  const distance = Math.hypot(dx, dz);
  const turning = turnTo(foe.yaw, heading(dx, dz));
  const turn = (speed: number) => {
    foe.yaw += Math.sign(turning) * Math.min(Math.abs(turning), speed * dt);
  };

  switch (foe.mood) {
    case 'rising':
      if (foe.time >= TIMING.rising) feel(foe, 'stalk');
      break;
    case 'stalk':
      turn(FOE.turn);
      if (distance > FOE.near * 0.8) {
        const x = foe.x + Math.sin(foe.yaw) * FOE.speed * dt;
        const z = foe.z - Math.cos(foe.yaw) * FOE.speed * dt;
        // It guards this place: it will not leave it to chase anyone.
        if (Math.hypot(x - arena.x, z - arena.z) < arena.radius) [foe.x, foe.z] = [x, z];
      }
      if (distance < FOE.near && Math.abs(turning) < 0.5 && foe.time > 0.35) {
        // The two blows take turns, so they can be learnt.
        foe.blow = foe.blow === 'cleave' ? 'slam' : 'cleave';
        feel(foe, 'windup');
        out.push({ type: 'windup', blow: foe.blow });
      }
      break;
    case 'windup':
      // It aims slower and slower: moving late is moving well.
      turn(FOE.turn * 0.35 * Math.max(0, 1 - foe.time / TIMING.windup[foe.blow]));
      if (foe.time >= TIMING.windup[foe.blow]) {
        feel(foe, 'strike');
        out.push({ type: 'strike', blow: foe.blow });
      }
      break;
    case 'strike':
      if (!foe.landed) strike(duel, input, out);
      if (foe.mood === 'strike' && foe.time >= TIMING.strike) feel(foe, 'recover');
      break;
    case 'recover':
      if (foe.time >= TIMING.recover[foe.blow]) feel(foe, 'stalk');
      break;
    case 'stagger':
      if (foe.time >= TIMING.stagger) feel(foe, 'stalk');
      break;
    case 'fallen':
      break;
  }
}

/** One step of the fight. Changes the duel and returns what happened in it. */
export function step(duel: Duel, input: DuelInput, dt: number): DuelEvent[] {
  const out: DuelEvent[] = [];
  if (duel.me.stance === 'down') return out;
  act(duel, input, dt, out);
  haunt(duel, input, dt, out);
  return out;
}

/** The traveller has no strength left. */
export function fall(duel: Duel): DuelEvent {
  take(duel.me, 'down');
  return { type: 'me_down' };
}
