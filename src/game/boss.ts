/** The duel of claims: what the dragon says, and what the visitor makes of it. */
export interface Duel {
  /** Claims still to be settled, by index; the first one is on the table. */
  queue: number[];
  /** How bright the ember burns. */
  light: number;
  /** Claims settled. */
  settled: number;
}

export const FULL_LIGHT = 3;

export const startDuel = (claims: number): Duel => ({
  queue: Array.from({ length: claims }, (_, i) => i),
  light: FULL_LIGHT,
  settled: 0,
});

/**
 * A right call burns the claim. A wrong one costs light, and the claim comes back
 * at the end of the line. Nobody loses: with no light left, the ember rests and catches again.
 */
export function judge(duel: Duel, right: boolean): Duel {
  const [current, ...rest] = duel.queue;
  if (current === undefined) return duel;
  if (right) return { ...duel, queue: rest, settled: duel.settled + 1 };
  const light = duel.light - 1;
  return { ...duel, queue: [...rest, current], light: light > 0 ? light : FULL_LIGHT };
}

/** Whether a name can be the one, given the letters found so far. */
export const fits = (name: string, letters: (string | null)[]): boolean =>
  name.length === letters.length && letters.every((letter, i) => !letter || letter === name[i]);
