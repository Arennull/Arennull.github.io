import { expect, it } from 'vitest';
import type { Audio } from '../engine/audio';
import { freshStart, IDLE, Session, type Start } from '../game/session';
import { newStory } from '../game/story';
import { SENTINEL, WORKSHOP } from '../world/level';
import shapes from '../world/structures.json';
import { Valley } from '../world/valley';
import { Soundscape } from './soundscape';

const valley = new Valley(shapes);

/** Lives some seconds of a game and says which music was asked for, and how many drums. */
function listen(start: Partial<Start>, seconds = 5, begin?: (game: Session) => void) {
  const music: (string | null)[] = [];
  let drums = 0;
  const nothing = () => {};
  const audio = {
    music: (name: string | null) => {
      if (name !== music.at(-1)) music.push(name);
      return Promise.resolve();
    },
    drum: () => drums++,
    ...{ indoors: nothing, bed: nothing, hear: nothing, shot: nothing, tone: nothing },
  } as unknown as Audio;
  const sound = new Soundscape(audio);
  const game = new Session(valley, { ...freshStart(), ...start });
  begin?.(game);
  for (let t = 0; t < seconds; t += 1 / 60) {
    game.tick(IDLE, 0, 1 / 60);
    sound.live(game, game.me, 0, 1 / 60);
  }
  return { music, drums };
}

it('each place has its music from the first step', () => {
  expect(listen({}).music).toEqual(['explore']);
  expect(listen({ position: [WORKSHOP.x, 0, WORKSHOP.z] }).music).toEqual(['inn']);
});

it('the fight has only drums', () => {
  const { music, drums } = listen({ position: [SENTINEL.x, 0, SENTINEL.z + 2.4] }, 5, (game) => {
    game.tick({ ...IDLE, interact: true }, 0, 1 / 60);
    while (game.encounterChoices().length === 0) game.next();
    game.decide('force');
  });
  expect(music).toEqual([null]);
  expect(drums).toBeGreaterThan(4);
});

it('the beacon, once lit in another sitting, does not sound again', () => {
  const story = { ...newStory(), sentinel: 'named', stone: 'placed' } as const;
  expect(listen({ story }).music).toEqual(['explore']);
});
