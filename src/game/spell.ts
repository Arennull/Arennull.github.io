import { embeddedEchoes, embeddedRunes } from '../lib/brain';
import { cosine, meanVec, type Vec } from '../lib/vector';

const find = (items: typeof embeddedRunes, id: string): Vec => {
  const found = items.find((item) => item.rune.id === id);
  if (!found) throw new Error(`Unknown rune "${id}"`);
  return found.vec;
};

/** How close two runes cast together land to an echo: the cosine of their real vectors. */
export const closeness = (runes: readonly [string, string], echo: string): number =>
  cosine(meanVec(runes.map((id) => find(embeddedRunes, id))), find(embeddedEchoes, echo));

export const RUNE_IDS = embeddedRunes.map((r) => r.rune.id);
export const ECHO_IDS = embeddedEchoes.map((e) => e.rune.id);

/** Every pair of runes, the closest to the echo first. */
export function bestPairs(echo: string): { runes: [string, string]; score: number }[] {
  return RUNE_IDS.flatMap((a, i) =>
    RUNE_IDS.slice(i + 1).map((b) => {
      const runes: [string, string] = [a, b];
      return { runes, score: closeness(runes, echo) };
    }),
  ).sort((x, y) => y.score - x.score);
}

export interface Blow {
  /** Cosine similarity, as it is. */
  score: number;
  /** 0–100. The best pair there is names the echo at once. */
  damage: number;
}

export const FULL = 100;

export function cast(runes: readonly [string, string], echo: string): Blow {
  const score = closeness(runes, echo);
  const best = bestPairs(echo)[0]!.score;
  return { score, damage: Math.max(0, Math.round((score / best) * FULL)) };
}
