import { expect, it } from 'vitest';
import type { Audio } from '../engine/audio';
import { freshStart, IDLE, Session, type Start } from '../game/session';
import { newStory } from '../game/story';
import { SENTINEL, THINGS, WORKSHOP } from '../world/level';
import shapes from '../world/structures.json';
import { Valley } from '../world/valley';
import { Soundscape } from './soundscape';

const valley = new Valley(shapes);

/** Lives some seconds of a game and says everything that was asked to sound. */
function listen(start: Partial<Start>, seconds = 5, begin?: (game: Session) => void) {
  const music: (string | null)[] = [];
  const shots: string[] = [];
  const tones: number[] = [];
  const echoes = new Set<string | null>();
  let drums = 0;
  const nothing = () => {};
  const audio = {
    music: (name: string | null) => {
      if (name !== music.at(-1)) music.push(name);
      return Promise.resolve();
    },
    drum: () => drums++,
    shot: (name: string) => shots.push(name),
    tone: (pitch: number) => tones.push(pitch),
    echo: (name: string | null) => echoes.add(name),
    ...{ walls: nothing, bed: nothing, hear: nothing, brush: nothing, drip: nothing },
  } as unknown as Audio;
  const sound = new Soundscape(audio);
  const game = new Session(valley, { ...freshStart(), ...start });
  begin?.(game);
  for (let t = 0; t < seconds; t += 1 / 60) {
    game.tick(IDLE, 0, 1 / 60);
    sound.live(game, game.me, 0, 1 / 60);
  }
  return { music, drums, shots, tones, echoes: [...echoes] };
}
const at = (place: { x: number; z: number }, dz = 0): Start['position'] => [
  place.x,
  0,
  place.z + dz,
];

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

it('each place answers in its own way', () => {
  expect(listen({ position: at(WORKSHOP) }).echoes).toEqual(['room']);
  expect(listen({ position: at(SENTINEL, 8) }).echoes).toEqual(['ruins']);
});

it('the ruins and the village are heard to live, each with its own', () => {
  const ruins = listen({ position: at(SENTINEL, 8) }, 60).shots;
  expect(ruins).toContain('stone_light');
  expect(ruins).toContain('stone_grind');
  expect(ruins).not.toContain('door_open');
  const village = listen({ position: [3, 0, 51] }, 90).shots;
  expect(village).toContain('door_open');
  expect(village).not.toContain('stone_light');
});

it('an inscription calls until it is read', () => {
  const stone = THINGS.find((thing) => thing.kind === 'rub' && thing.id === 'grove')!;
  const position = at(stone, 4);
  expect(listen({ position }, 20).tones).toContain(220);
  expect(listen({ position, story: { ...newStory(), rubbings: ['grove'] } }, 20).tones).toEqual([]);
});
