export type Lang = 'en' | 'es' | 'ja';
export const LANGS: Lang[] = ['en', 'es', 'ja'];
export type L10n = Record<Lang, string>;

export type Cluster = 'rag' | 'embeddings' | 'brains' | 'eval' | 'projects' | 'about';

export interface KnowledgeNode {
  id: string;
  cluster: Cluster;
  title: L10n;
  text: L10n;
}

export interface PreparedQuery {
  id: string;
  question: L10n;
  /** Answer written from the cited fragments. */
  answer: L10n;
  /** What a model tends to say with no retrieval: fluent, generic, unverifiable. */
  ungrounded: L10n;
  /** Fragments the answer was written from; a test checks retrieval really returns them. */
  cites: string[];
}

/** A word the traveller can cast, or a forgotten thing that has to be named. */
export interface Rune {
  id: string;
  word: L10n;
}

export interface BrainData {
  model: string;
  dims: number;
  nodes: { id: string; pos: [number, number, number]; vec: string }[];
  edges: [number, number, number][];
  queries: { id: string; vec: string }[];
  /** Runes and echoes, once what all of them have in common is taken away. */
  runes: { id: string; vec: string }[];
  echoes: { id: string; vec: string }[];
}
