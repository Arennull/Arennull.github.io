import { TIMING, type Blow, type Duel } from '../game/duel';
import type { Session } from '../game/session';
import type { NpcId } from '../game/story';
import { PACE } from './walker';

/**
 * Which movements each body is making, and at what instant of them. Pure: it only reads
 * the game, so what is seen always matches what the rules say.
 */

/** Seconds that each clip lasts. */
export const CLIPS = {
  idle: 2.5,
  walk: 1.33,
  jog: 0.93,
  sprint: 0.67,
  interact: 2,
  pick_up: 0.83,
  kneel: 5.2,
  talk: 2.93,
  roll: 1.47,
  hit: 0.33,
  fall: 2.4,
  guard: 1.67,
  slam: 1.53,
  cut_a: 0.43,
  cut_a_rest: 0.97,
  cut_b: 0.53,
  cut_b_rest: 1.03,
  cleave: 2,
  block: 1.23,
  stagger: 1.07,
  arms_folded: 2.5,
  hammer: 0.97,
  eat: 1.33,
  trudge: 1.33,
  loom: 1.33,
  get_up: 1.53,
  nod: 2.5,
} as const;
export type ClipId = keyof typeof CLIPS;

/** Someone can walk with the legs and guard with the arms. */
export type Half = 'legs' | 'arms';
export interface Part {
  clip: ClipId;
  half?: Half;
  /** The instant of the clip, in seconds. */
  at: number;
  weight: number;
}
export interface Act {
  parts: Part[];
  /** Seconds to go from whatever it was doing to this. */
  fade: number;
}

const one = (clip: ClipId, at: number, fade: number): Act => ({
  parts: [{ clip, at: Math.min(at, CLIPS[clip] - 0.001), weight: 1 }],
  fade,
});
const loop = (clip: ClipId, time: number, fade = 0.3): Act => one(clip, time % CLIPS[clip], fade);

/** Goes through pairs [real second, second of the clip], in straight lines. */
export function along(keys: readonly (readonly [number, number])[], t: number): number {
  for (let i = 1; i < keys.length; i++) {
    const [t0, a] = keys[i - 1]!;
    const [t1, b] = keys[i]!;
    if (t <= t1) return a + ((b - a) * Math.max(0, t - t0)) / (t1 - t0);
  }
  return keys.at(-1)![1];
}

const GAITS: readonly (readonly [ClipId, number])[] = [
  ['idle', 0],
  ['walk', PACE.walk],
  ['jog', PACE.jog],
  ['sprint', PACE.sprint],
];

/** Legs at any speed: the two nearest gaits mixed, always with the same foot in front. */
export function gait(speed: number, steps: number, time: number, still: ClipId = 'idle'): Act {
  const top = GAITS.findIndex(([, pace]) => pace >= speed);
  const high = top < 0 ? GAITS.length - 1 : Math.max(top, 1);
  const [from, slow] = GAITS[high - 1]!;
  const [to, fast] = GAITS[high]!;
  const share = Math.min(1, Math.max(0, (speed - slow) / (fast - slow)));
  const at = (clip: ClipId) =>
    clip === 'idle' ? time % CLIPS[still] : ((steps / 2) % 1) * CLIPS[clip];
  return {
    parts: [
      { clip: from === 'idle' ? still : from, at: at(from), weight: 1 - share },
      { clip: to, at: at(to), weight: share },
    ],
    fade: 0.14,
  };
}

/** The arms of one movement over the legs of another. */
const over = (arms: Act, legs: Act): Act => ({
  parts: [
    ...arms.parts.map((part): Part => ({ ...part, half: 'arms' })),
    ...legs.parts.map((part): Part => ({ ...part, half: 'legs' })),
  ],
  fade: arms.fade,
});

function fencing({ me }: Duel, legs: Act): Act | null {
  const t = me.time;
  switch (me.stance) {
    case 'attack': {
      const [cut, rest] = me.swing
        ? (['cut_b', 'cut_b_rest'] as const)
        : (['cut_a', 'cut_a_rest'] as const);
      return t < CLIPS[cut] ? one(cut, t, 0.06) : one(rest, t - CLIPS[cut], 0.04);
    }
    case 'block':
      return over(
        one(
          'block',
          along(
            [
              [0, 0.1],
              [0.12, 0.45],
              [2, 0.6],
            ],
            t,
          ),
          0.08,
        ),
        legs,
      );
    case 'dodge':
      return one(
        'roll',
        along(
          [
            [0, 0.05],
            [TIMING.dodge, 1.15],
          ],
          t,
        ),
        0.06,
      );
    case 'hurt':
      return one('hit', (t / TIMING.hurt) * CLIPS.hit, 0.05);
    case 'down':
      return one('fall', t, 0.1);
    case 'ready':
      return null;
  }
}

export function travellerAct(game: Session, time: number): Act {
  const { me, scene, gesture, duel } = game;
  if (scene.kind === 'fallen') return one('fall', scene.time, 0.1);
  if (gesture)
    switch (gesture.kind) {
      case 'rub':
        return one('interact', gesture.time * 0.92, 0.2);
      case 'take':
        return one('pick_up', gesture.time, 0.15);
      case 'place':
        return one('interact', gesture.time * 1.2, 0.2);
      case 'eat':
        return one('eat', gesture.time, 0.15);
      case 'wake':
        return one('get_up', gesture.time * 0.85, 0);
    }
  const legs = gait(Math.hypot(me.vx, me.vz), game.gait, time, duel ? 'guard' : 'idle');
  return (duel && fencing(duel, legs)) ?? legs;
}

/** When each blow of the sentinel lands within its clip. */
const LANDS: Record<Blow, number> = { slam: 0.62, cleave: 0.78 };

/** How awake the sentinel is, from 0 to 1: his letters shine that much. */
export function sentinelGlow(game: Session): number {
  const { duel, story, settled, scene } = game;
  if (duel) {
    if (duel.foe.mood === 'rising') return Math.min(1, duel.foe.time / 1.2);
    if (duel.foe.mood === 'windup') return 1 + duel.foe.time * 0.9;
    if (duel.foe.mood === 'fallen') return Math.max(0, 1.6 - duel.foe.time);
    return 1;
  }
  if (story.sentinel === 'named') return Math.max(0.12, 1.5 - settled * 0.25);
  if (story.sentinel === 'broken') return 0;
  return scene.kind === 'naming' ? 0.3 + scene.said.length * 0.3 : 0.16;
}

const KNELT = 1.2;
export function sentinelAct(game: Session, time: number): Act {
  const { duel, story, settled } = game;
  if (!duel) {
    // Stone does not breathe: he stands or kneels without a tremor.
    if (story.sentinel === 'named') return one('kneel', KNELT, settled > 5 ? 0 : 1.6);
    return one('guard', 0.4, 0.5);
  }
  const { foe } = duel;
  const lands = LANDS[foe.blow];
  switch (foe.mood) {
    case 'rising':
      return one(
        'loom',
        along(
          [
            [0, 0.2],
            [TIMING.rising, 1.2],
          ],
          foe.time,
        ),
        1.4,
      );
    case 'stalk':
      return loop('trudge', time * 1.15, 0.25);
    case 'windup': {
      const long = TIMING.windup[foe.blow];
      return one(
        foe.blow,
        along(
          [
            [0, 0],
            [long * 0.55, lands * 0.6],
            [long, lands * 0.72],
          ],
          foe.time,
        ),
        0.3,
      );
    }
    case 'strike':
      return one(
        foe.blow,
        along(
          [
            [0, lands * 0.72],
            [0.12, lands],
            [TIMING.strike, lands + 0.08],
          ],
          foe.time,
        ),
        0.04,
      );
    case 'recover':
      return one(
        foe.blow,
        along(
          [
            [0, lands + 0.08],
            [TIMING.recover[foe.blow], CLIPS[foe.blow]],
          ],
          foe.time,
        ),
        0.1,
      );
    case 'stagger':
      return one(
        'stagger',
        along(
          [
            [0, 0],
            [TIMING.stagger, CLIPS.stagger],
          ],
          foe.time,
        ),
        0.08,
      );
    case 'fallen':
      return one('fall', Math.min(0.9, foe.time * 0.5), 0.2);
  }
}

export function npcAct(id: NpcId, game: Session | null, time: number): Act {
  const talking = game?.scene.kind === 'talk' && game.scene.npc === id;
  if (talking) {
    const line = game.words().line;
    if (line && line.who !== id) return loop(id === 'mara' ? 'arms_folded' : 'idle', time, 0.4);
    return loop('talk', time, 0.35);
  }
  if (id === 'mara') return loop('arms_folded', time, 0.5);
  // Edric strikes three times and looks at the stone.
  const beat = time % (CLIPS.hammer * 3 + CLIPS.idle * 1.6);
  return beat < CLIPS.hammer * 3 ? loop('hammer', beat, 0.25) : loop('idle', time, 0.4);
}

/** Seconds since Edric's last blow, for the sound and the sparks. Null while he rests. */
export function hammerBlow(before: number, now: number): boolean {
  const cycle = CLIPS.hammer * 3 + CLIPS.idle * 1.6;
  const count = (t: number) => {
    const beat = t % cycle;
    const whole = Math.floor(t / cycle) * 3;
    return whole + Math.min(3, Math.floor(Math.max(0, beat + CLIPS.hammer * 0.5) / CLIPS.hammer));
  };
  return count(now) > count(before);
}
