import { knowledge } from '../../content/knowledge';
import { queries } from '../../content/queries';
import { echoes, runes } from '../../content/runes';
import raw from '../data/brain.json';
import { LANGS } from './types';
import type { BrainData, KnowledgeNode, Lang, PreparedQuery, Rune } from './types';
import { buildLexicalIndex, rrf, type LexicalIndex } from './lexical';
import { decodeVec, meanVec, rank, topK, type Scored, type Vec } from './vector';

const data = raw as unknown as BrainData;

export interface Neuron {
  index: number;
  node: KnowledgeNode;
  pos: [number, number, number];
  vec: Vec;
}

function byId<T extends { id: string }>(items: T[], id: string, what: string): T {
  const found = items.find((item) => item.id === id);
  if (!found) throw new Error(`brain.json is stale: unknown ${what} "${id}". Run build:brain.`);
  return found;
}

export const dims = data.dims;

export const neurons: Neuron[] = data.nodes.map((n, index) => ({
  index,
  node: byId(knowledge, n.id, 'fragment'),
  pos: n.pos,
  vec: decodeVec(n.vec),
}));

export const edges = data.edges;

export function neuronById(id: string): Neuron {
  const found = neurons.find((n) => n.node.id === id);
  if (!found) throw new Error(`Unknown neuron "${id}"`);
  return found;
}

export interface EmbeddedQuery {
  query: PreparedQuery;
  vec: Vec;
}

export const embeddedQueries: EmbeddedQuery[] = data.queries.map((q) => ({
  query: byId(queries, q.id, 'query'),
  vec: decodeVec(q.vec),
}));

export interface EmbeddedRune {
  rune: Rune;
  vec: Vec;
}

export const embeddedRunes: EmbeddedRune[] = data.runes.map((r) => ({
  rune: byId(runes, r.id, 'rune'),
  vec: decodeVec(r.vec),
}));

export const embeddedEchoes: EmbeddedRune[] = data.echoes.map((e) => ({
  rune: byId(echoes, e.id, 'echo'),
  vec: decodeVec(e.vec),
}));

export const SEARCH_K = 8;
export const FINAL_K = 5;

export interface Retrieval {
  /** Top SEARCH_K by cosine similarity against the query embedding. */
  vector: Scored<Neuron>[];
  /** Top SEARCH_K by BM25 over the fragment text in the visitor's language. */
  lexical: Scored<Neuron>[];
  /** Both lists merged by reciprocal rank fusion. */
  fused: Scored<Neuron>[];
  /** The FINAL_K fused results handed to the answer as sources. */
  final: Scored<Neuron>[];
}

const vecOf = (n: Neuron) => n.vec;

const lexicalIndexes = Object.fromEntries(
  LANGS.map((lang) => [
    lang,
    buildLexicalIndex(neurons, (n) => `${n.node.title[lang]} ${n.node.text[lang]}`),
  ]),
) as Record<Lang, LexicalIndex<Neuron>>;

/** Hybrid retrieval: vector search and keyword search, fused by rank. */
export function retrieve(queryVec: Vec, queryText: string, lang: Lang): Retrieval {
  const vector = topK(queryVec, neurons, vecOf, SEARCH_K);
  const lexical = lexicalIndexes[lang].search(queryText, SEARCH_K);
  const fused = rrf([vector.map((s) => s.item), lexical.map((s) => s.item)], (n) => n.node.id);
  return { vector, lexical, fused, final: fused.slice(0, FINAL_K) };
}

export function rankNeurons(queryVec: Vec): Scored<Neuron>[] {
  return rank(queryVec, neurons, vecOf);
}

export type Mode = 'vector' | 'lexical' | 'hybrid';
export const MODES: Mode[] = ['vector', 'lexical', 'hybrid'];

/** Fragments ranked one way only, best first: what each half finds, and what both find together. */
export function rankBy(mode: Mode, queryVec: Vec, queryText: string, lang: Lang): Neuron[] {
  if (mode === 'vector') return rankNeurons(queryVec).map((s) => s.item);
  if (mode === 'lexical') {
    return lexicalIndexes[lang].search(queryText, neurons.length).map((s) => s.item);
  }
  return retrieve(queryVec, queryText, lang).fused.map((s) => s.item);
}

/** How many keyword hits lend their vectors to a query that has none of its own. */
const FEEDBACK_K = 3;

/**
 * Search for text nobody embedded beforehand. There is no model in the browser
 * to turn it into a vector, so the best keyword hits stand in for it: their
 * mean vector is the query (pseudo-relevance feedback), and from there on it is
 * the same hybrid retrieval. Null when no word of the text is known.
 */
export function searchText(text: string, lang: Lang): Retrieval | null {
  const seeds = lexicalIndexes[lang].search(text, FEEDBACK_K);
  if (seeds.length === 0) return null;
  return retrieve(meanVec(seeds.map((s) => s.item.vec)), text, lang);
}
