import { queries } from '../../content/queries';
import { ARCHIVE_ROUNDS } from '../../content/story';
import type { Lang } from '../lib/types';
import { embeddedQueries, neuronById, rankNeurons, searchText, type Neuron } from '../lib/brain';
import { seeded, shuffle } from '../lib/random';

/** Pages that hold no answer come from this far down the ranking, so nobody can argue. */
const ELSEWHERE = [14, 24];

export interface Round {
  question: Record<Lang, string>;
  answer: Record<Lang, string>;
  /** What the Voice says, with nothing behind it. */
  voice: Record<Lang, string>;
  pages: Neuron[];
  /** Ids of the pages that hold the answer. */
  right: string[];
}

export function buildRound(id: string): Round {
  const found = embeddedQueries.find((q) => q.query.id === id);
  if (!found) throw new Error(`Unknown question "${id}"`);
  const { query, vec } = found;
  const ranked = rankNeurons(vec).map((s) => s.item);
  const others = ranked.filter((n) => !query.cites.includes(n.node.id));
  const pages = [
    ...ranked.filter((n) => query.cites.includes(n.node.id)),
    ...ELSEWHERE.map((i) => others[i]!),
  ];
  return {
    question: query.question,
    answer: query.answer,
    voice: query.ungrounded,
    pages: shuffle(pages, seeded(id.length)),
    right: query.cites,
  };
}

/** Questions with an answer already written, except the ones Ilse asks. */
export const SUGGESTED = queries.filter((q) => !ARCHIVE_ROUNDS.includes(q.id));

export interface Reply {
  /** Written beforehand, for the suggested questions; a free one only gets its pages. */
  answer: string | null;
  /** None at all means that the only honest answer is "I don't know". */
  pages: Neuron[];
}

export function askArchive(text: string, lang: Lang): Reply {
  const known = SUGGESTED.find((q) => q.question[lang] === text);
  if (known) return { answer: known.answer[lang], pages: known.cites.map(neuronById) };
  const pages = searchText(text, lang)?.final.slice(0, 3) ?? [];
  return { answer: null, pages: pages.map((s) => s.item) };
}
