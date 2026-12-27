import { describe, expect, it } from 'vitest';
import { IDLE, Session } from '../game/session';
import {
  along,
  CLIPS,
  gait,
  hammerBlow,
  npcAct,
  sentinelAct,
  travellerAct,
  type Act,
} from './acting';
import { SENTINEL } from './level';
import shapes from './structures.json';
import { Valley } from './valley';
import { PACE } from './walker';

const sound = (act: Act) => {
  // Legs and arms may follow different movements, but each half has exactly one whole.
  for (const half of ['legs', 'arms'] as const) {
    const mine = act.parts.filter((part) => !part.half || part.half === half);
    expect(mine.reduce((sum, part) => sum + part.weight, 0)).toBeCloseTo(1);
  }
  for (const { clip, at, weight } of act.parts) {
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(CLIPS[clip]);
    expect(weight).toBeGreaterThanOrEqual(0);
  }
};

describe('acting', () => {
  it('goes through its keys and stays at the ends', () => {
    const keys = [
      [0, 1],
      [2, 3],
    ] as const;
    expect([-1, 0, 1, 2, 9].map((t) => along(keys, t))).toEqual([1, 1, 2, 3, 3]);
  });

  it('mixes gaits at any speed', () => {
    for (let speed = 0; speed < 8; speed += 0.13) sound(gait(speed, speed * 3.7, speed * 11));
    expect(gait(PACE.jog, 0.5, 0).parts.find((part) => part.clip === 'jog')?.weight).toBe(1);
    expect(gait(0, 3, 1).parts[0]).toMatchObject({ clip: 'idle', weight: 1 });
  });

  it('always has a movement within its clip, in a whole fight', () => {
    const game = new Session(new Valley(shapes));
    Object.assign(game.me, { x: SENTINEL.x, z: SENTINEL.z + 2.4, yaw: 0 });
    game.tick({ ...IDLE, interact: true }, 0, 1 / 60);
    for (let i = 0; i < 9 && !game.duel; i++) {
      if (game.encounterChoices().length) game.decide('force');
      else game.next();
    }
    expect(game.duel).not.toBeNull();
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) {
      game.tick(
        { ...IDLE, attack: i % 50 === 0, dodge: i % 170 === 0, block: i % 240 > 200 },
        0,
        1 / 60,
      );
      for (const act of [travellerAct(game, i / 60), sentinelAct(game, i / 60)]) {
        sound(act);
        for (const part of act.parts) seen.add(part.clip);
      }
      sound(npcAct('edric', game, i / 60));
      sound(npcAct('mara', game, i / 60));
    }
    for (const clip of ['slam', 'cleave', 'trudge', 'cut_a', 'loom'])
      expect(seen, clip).toContain(clip);
  });

  it('strikes the anvil three times and rests', () => {
    let blows = 0;
    for (let t = 0; t < 69.1; t += 1 / 60) if (hammerBlow(t, t + 1 / 60)) blows++;
    expect(blows).toBeGreaterThanOrEqual(29);
    expect(blows).toBeLessThanOrEqual(31);
  });
});
