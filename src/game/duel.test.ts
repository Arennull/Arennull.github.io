import { describe, expect, it } from 'vitest';
import {
  FULL_STAMINA,
  heading,
  newDuel,
  SENTINEL_HEALTH,
  step,
  TIMING,
  type Duel,
  type DuelEvent,
  type DuelInput,
} from './duel';

const DT = 1 / 60;
const still = { attack: false, block: false, dodge: false };

/** Plays until `seconds` pass or `until` says so. The traveller always looks at the sentinel. */
function fight(
  duel: Duel,
  place: { x: number; z: number },
  choose: (duel: Duel) => Partial<DuelInput>,
  seconds: number,
  until: (events: DuelEvent[]) => boolean = () => false,
) {
  const all: DuelEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const yaw = heading(duel.foe.x - place.x, duel.foe.z - place.z);
    all.push(...step(duel, { ...place, yaw, ...still, ...choose(duel) }, DT));
    if (until(all)) break;
  }
  return all;
}
const has = (type: DuelEvent['type']) => (events: DuelEvent[]) =>
  events.some((e) => e.type === type);
const start = () => newDuel([0, 0], Math.PI, 9);
const near = { x: 0, z: 2 };

describe('the duel', () => {
  it('gives time to get ready while it rises', () => {
    const events = fight(start(), near, () => ({}), TIMING.rising - 0.1);
    expect(events).toEqual([]);
  });

  it('warns before every blow', () => {
    const events = fight(start(), near, () => ({}), 8, has('hurt'));
    const kinds = events.map((e) => e.type);
    expect(kinds.indexOf('windup')).toBeGreaterThanOrEqual(0);
    expect(kinds.indexOf('windup')).toBeLessThan(kinds.indexOf('hurt'));
  });

  it('a block turns most of the blow away', () => {
    const events = fight(start(), near, () => ({ block: true }), 8, has('blocked'));
    const blow = events.find((e) => e.type === 'blocked');
    expect(blow?.type === 'blocked' && blow.amount).toBeLessThan(10);
    expect(has('hurt')(events)).toBe(false);
  });

  it('a block raised at the last moment leaves it open', () => {
    const duel = start();
    const late = (d: Duel) => ({
      block: d.foe.mood === 'windup' && d.foe.time > TIMING.windup[d.foe.blow] - 0.1,
    });
    const events = fight(
      duel,
      near,
      (d) => ({ block: late(d).block || d.foe.mood === 'strike' }),
      8,
      has('parried'),
    );
    expect(has('parried')(events)).toBe(true);
    expect(duel.foe.mood).toBe('stagger');
  });

  it('a roll at the right time avoids the blow', () => {
    const roll = (d: Duel) => ({
      dodge: d.foe.mood === 'windup' && d.foe.time > TIMING.windup[d.foe.blow] - 0.08,
    });
    const events = fight(start(), near, roll, 6);
    expect(has('strike')(events)).toBe(true);
    expect(has('hurt')(events)).toBe(false);
  });

  it('nobody can swing for ever without resting', () => {
    const duel = start();
    fight(duel, { x: 0, z: 30 }, () => ({ attack: true }), 6);
    expect(duel.me.stamina).toBeLessThan(FULL_STAMINA * 0.4);
  });

  it('can be won by someone who waits for the openings', () => {
    const duel = start();
    const patient = (d: Duel) => {
      const { mood, time, blow } = d.foe;
      const coming = mood === 'windup' && time > TIMING.windup[blow] - 0.08;
      return { dodge: coming, attack: mood === 'recover' || mood === 'stagger' };
    };
    const events = fight(duel, near, patient, 90, has('foe_down'));
    expect(has('foe_down')(events)).toBe(true);
    expect(has('hurt')(events)).toBe(false);
    expect(duel.foe.health).toBe(0);
  });

  it('one swing lands once', () => {
    const duel = start();
    fight(duel, near, () => ({}), TIMING.rising + 0.05);
    let pressed = false;
    fight(
      duel,
      near,
      () => {
        const attack = !pressed;
        pressed = true;
        return { attack };
      },
      TIMING.attack,
    );
    expect(duel.foe.health).toBe(SENTINEL_HEALTH - 9);
  });

  it('never leaves the place it guards', () => {
    const duel = start();
    fight(duel, { x: 60, z: 0 }, () => ({}), 20);
    expect(Math.hypot(duel.foe.x, duel.foe.z)).toBeLessThanOrEqual(9);
  });
});
