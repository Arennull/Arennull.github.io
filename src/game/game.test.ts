import { describe, expect, it } from 'vitest';
import { ARCHIVE_ROUNDS, CLAIMS, NAMING, RIDDLES } from '../../content/story';
import { queries } from '../../content/queries';
import { FULL_LIGHT, fits, judge, startDuel } from './boss';
import { JOBS, TASKS, runGolem, type Card } from './golem';
import { FIRES_NEEDED, TRIALS, TRUE_NAME } from './places';
import { hopeOf, knownName, newGame, nextPlace, reduce, restore, summitOpen } from './progress';
import { heaviest, weighAll } from './scales';
import { ECHO_IDS, FULL, bestPairs, cast } from './spell';

describe('spells by meaning', () => {
  /** The pair anyone would think of has to be the best one, by the real vectors. */
  const OBVIOUS: Record<string, [string, string]> = {
    bird: ['animal', 'wings'],
    snow: ['cold', 'sky'],
    lullaby: ['voice', 'sleep'],
  };

  it.each(ECHO_IDS)('names "%s" at once with the two runes that make sense', (echo) => {
    const best = bestPairs(echo)[0]!;
    expect([...best.runes].sort()).toEqual([...OBVIOUS[echo]!].sort());
    expect(cast(OBVIOUS[echo]!, echo).damage).toBe(FULL);
  });

  it.each(ECHO_IDS)('barely scratches "%s" with most pairs', (echo) => {
    const blows = bestPairs(echo).map(({ runes }) => cast(runes, echo).damage);
    expect(blows.filter((d) => d < 60).length).toBeGreaterThan(blows.length * 0.6);
  });

  it('does not care about the order', () => {
    expect(cast(['wings', 'animal'], 'bird')).toEqual(cast(['animal', 'wings'], 'bird'));
  });
});

describe('the golem', () => {
  const orders = (cards: Card[], slots: number): Card[][] =>
    slots === 0
      ? [[]]
      : cards.flatMap((c) =>
          orders(
            cards.filter((x) => x !== c),
            slots - 1,
          ).map((rest) => [c, ...rest]),
        );

  it('needs memory before cooking for someone', () => {
    expect(runGolem('supper', ['remember', 'cook', 'serve']).fault).toBeNull();
    expect(runGolem('supper', ['cook', 'remember', 'serve']).fault).toBe('forgotWho');
    expect(runGolem('supper', ['serve', 'cook', 'remember']).fault).toBe('servedNothing');
  });

  it('opens nothing without looking and asking', () => {
    expect(runGolem('gate', ['look', 'ask', 'open', 'carry']).fault).toBeNull();
    expect(runGolem('gate', ['ask', 'open', 'look', 'carry']).fault).toBe('openedBlind');
    expect(runGolem('gate', ['look', 'open', 'ask', 'carry']).fault).toBe('openedUnasked');
    expect(runGolem('gate', ['look', 'ask', 'carry', 'open']).fault).toBe('hitTheGate');
    expect(runGolem('gate', ['look', 'run', 'open', 'carry']).fault).toBe('ran');
  });

  it.each(JOBS)('can do "%s", and most orders fail', (job) => {
    const all = orders(TASKS[job].cards, TASKS[job].slots);
    const good = all.filter((o) => runGolem(job, o).fault === null);
    expect(good.length).toBeGreaterThan(0);
    expect(good.length).toBeLessThan(all.length / 10);
  });
});

describe('progress', () => {
  it('spells the name letter by letter, whatever the order', () => {
    let state = reduce(newGame, { type: 'light', id: 'forest' });
    state = reduce(state, { type: 'light', id: 'forge' });
    state = reduce(state, { type: 'light', id: 'forge' });
    expect(state.fires).toHaveLength(2);
    expect(knownName(state)).toEqual(['I', null, null, 'A', null]);
    for (const id of TRIALS) state = reduce(state, { type: 'light', id });
    expect(knownName(state).join('')).toBe(TRUE_NAME);
  });

  it('opens the summit with three fires, and always knows where to go', () => {
    let state = reduce(newGame, { type: 'tell' });
    const visited: string[] = [];
    for (let i = 0; i < FIRES_NEEDED; i++) {
      expect(summitOpen(state)).toBe(false);
      const id = nextPlace(state);
      visited.push(id);
      state = reduce(state, { type: 'light', id: id as (typeof TRIALS)[number] });
    }
    expect(new Set(visited).size).toBe(FIRES_NEEDED);
    expect(nextPlace(state)).toBe('summit');
    expect(nextPlace(newGame)).toBe('village');
    expect(nextPlace(reduce(state, { type: 'win' }))).toBe('hall');
  });

  it('brings light back a little at a time, and the day only at the end', () => {
    const lit = TRIALS.reduce((s, id) => reduce(s, { type: 'light', id }), newGame);
    expect(hopeOf(newGame)).toBe(0);
    expect(hopeOf(lit)).toBeLessThan(0.5);
    expect(hopeOf(reduce(lit, { type: 'win' }))).toBe(1);
  });

  it('survives a broken save', () => {
    expect(restore(null)).toEqual(newGame);
    expect(restore('{oops')).toEqual(newGame);
    expect(restore('[1]').fires).toEqual([]);
    const saved = restore('{"told":true,"fires":["forest","nowhere","forest"],"won":"yes"}');
    expect(saved).toEqual({ awake: false, told: true, fires: ['forest'], won: false });
    expect(restore(JSON.stringify(saved))).toEqual(saved);
  });
});

describe('the scales', () => {
  const { few, all } = weighAll();

  it('cannot tell the Scribe from the Twins with a few questions', () => {
    expect(heaviest(few)).toEqual(['lexical', 'hybrid']);
  });

  it('leaves one winner with all of them', () => {
    expect(heaviest(all)).toEqual(['hybrid']);
    expect(all.lexical).toBeLessThan(few.lexical);
  });
});

describe('the duel', () => {
  it('burns a claim with each right call, and brings back the ones missed', () => {
    let duel = startDuel(3);
    duel = judge(duel, false);
    expect(duel).toEqual({ queue: [1, 2, 0], light: FULL_LIGHT - 1, settled: 0 });
    for (let i = 0; i < 3; i++) duel = judge(duel, true);
    expect(duel.queue).toEqual([]);
    expect(duel.settled).toBe(3);
    expect(judge(duel, false)).toEqual(duel);
  });

  it('never ends in defeat', () => {
    let duel = startDuel(2);
    for (let i = 0; i < 20; i++) {
      duel = judge(duel, false);
      expect(duel.light).toBeGreaterThan(0);
    }
  });

  it('mixes truths and lies', () => {
    expect(CLAIMS.some((c) => c.holds)).toBe(true);
    expect(CLAIMS.some((c) => !c.holds)).toBe(true);
  });

  it('leaves only the true name standing with any three letters', () => {
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 2],
      [1, 3],
      [1, 4],
      [2, 3],
      [2, 4],
      [3, 4],
    ]) {
      const letters = [...TRUE_NAME].map((c, i) => (i === a || i === b ? null : c));
      expect(NAMING.choices.filter((name) => fits(name, letters))).toEqual([TRUE_NAME]);
    }
  });
});

describe('the script', () => {
  it('has a riddle for each echo and a real question for each round of the Archive', () => {
    expect(Object.keys(RIDDLES)).toEqual(ECHO_IDS);
    const ids = queries.map((q) => q.id);
    for (const round of ARCHIVE_ROUNDS) expect(ids).toContain(round);
  });
});
