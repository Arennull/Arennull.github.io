import { describe, expect, it } from 'vitest';
import { NAME_IDEAS, OATH_TEXT, RANKS, fillIn, titled } from '../../content/hero';
import * as story from '../../content/story';
import { LANGS } from '../lib/types';
import { seeded } from '../lib/random';
import {
  CHOICES,
  EMBLEMS,
  EMBLEM_ART,
  EMBLEM_SIZE,
  NAME_LENGTH,
  TOP_LEVEL,
  cleanName,
  defaultHero,
  levelOf,
  randomHero,
  restoreHero,
} from './hero';
import { TRIALS } from './places';
import { newGame, reduce, restore } from './progress';

describe('the hero', () => {
  const hero = defaultHero('Alba');

  it('has a clean name: one line, no braces, not too long', () => {
    expect(cleanName('  Alba \n de   Verumbra ')).toBe('Alba de Verumbra');
    expect(cleanName('{name}\u0000')).toBe('name');
    expect([...cleanName('🔥'.repeat(40))]).toHaveLength(NAME_LENGTH);
    expect(cleanName('   ')).toBe('');
  });

  it('comes back from what was saved, and only if it is whole', () => {
    expect(restoreHero(JSON.parse(JSON.stringify(hero)))).toEqual(hero);
    expect(restoreHero({ ...hero, helm: 'bucket' })).toBeNull();
    expect(restoreHero({ ...hero, name: ' ' })).toBeNull();
    expect(restoreHero(null)).toBeNull();
  });

  it('survives starting over, unlike the journey', () => {
    let state = reduce(newGame, { type: 'dress', hero });
    state = reduce(state, { type: 'light', id: 'forge' });
    expect(restore(JSON.stringify(state))).toEqual(state);
    expect(reduce(state, { type: 'reset' })).toEqual({ ...newGame, hero });
  });

  it('can be made at random, always from the lists', () => {
    const random = seeded(3);
    for (let i = 0; i < 40; i++) {
      const made = randomHero(NAME_IDEAS.es, random);
      expect(restoreHero(made)).toEqual(made);
    }
  });

  it('has a rank for every level', () => {
    expect(levelOf(newGame)).toBe(1);
    expect(levelOf({ fires: TRIALS, won: true })).toBe(TOP_LEVEL);
    expect(RANKS).toHaveLength(TOP_LEVEL);
  });

  it('has emblems of the right size', () => {
    for (const emblem of EMBLEMS) {
      expect(EMBLEM_ART[emblem]).toHaveLength(EMBLEM_SIZE);
      for (const row of EMBLEM_ART[emblem]) expect(row).toMatch(/^[.#]{7}$/);
    }
  });

  it('fits its own ideas for a name', () => {
    for (const lang of LANGS) {
      for (const name of NAME_IDEAS[lang]) expect(cleanName(name)).toBe(name);
    }
  });
});

describe('lines about the hero', () => {
  it('leave no gap unfilled in any language', () => {
    const lines = Object.values(story)
      .flat()
      .filter((x): x is story.Line => typeof x === 'object' && 'who' in x);
    expect(lines.some(({ text }) => text.es.includes('{name}'))).toBe(true);
    for (const oath of CHOICES.oath) {
      const hero = { ...defaultHero('Alba'), oath };
      for (const { text } of lines) {
        for (const lang of LANGS) expect(fillIn(text[lang], hero, lang)).not.toMatch(/[{}]/);
      }
      expect(fillIn('{payoff}', hero, 'es')).toBe(OATH_TEXT[oath].payoff.es);
    }
  });

  it('put the epithet where each language wants it', () => {
    expect(titled(defaultHero('Alba'), 'es')).toBe('Alba, quien pregunta');
    expect(titled(defaultHero('レン'), 'ja')).toBe('問う者レン');
  });
});
