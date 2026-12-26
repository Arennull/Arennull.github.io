import { MODES, type Mode } from '../lib/brain';
import { evaluate, type EvalRow } from '../lib/eval';

/** The three ways of searching, turned into people. */
export type Contender = Mode;
export const CONTENDER_IDS: Contender[] = MODES;

/** The language whose eight questions make a draw: too few cases to tell them apart. */
const FEW = 'ja';

const recallOf = (rows: EvalRow[]) =>
  Object.fromEntries(rows.map((row) => [row.mode, row.recall])) as Record<Contender, number>;

export interface Weighing {
  /** Share of the sources each contender brings back with the questions in one language. */
  few: Record<Contender, number>;
  /** The same questions in every language. */
  all: Record<Contender, number>;
}

/** Weighs them for real, over the texts and vectors of this very site. */
export function weighAll(): Weighing {
  const result = evaluate();
  return { few: recallOf(result.byLang[FEW]), all: recallOf(result.overall) };
}

export const heaviest = (weights: Record<Contender, number>): Contender[] => {
  const top = Math.max(...Object.values(weights));
  return CONTENDER_IDS.filter((id) => weights[id] === top);
};
