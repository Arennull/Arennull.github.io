import { describe, expect, it } from 'vitest';
import { knowledge } from '../../content/knowledge';
import { queries } from '../../content/queries';
import { echoes, runes } from '../../content/runes';
import {
  dims,
  edges,
  embeddedEchoes,
  embeddedQueries,
  embeddedRunes,
  neuronById,
  neurons,
  retrieve,
  SEARCH_K,
} from './brain';
import { LANGS } from './types';
import { cosine } from './vector';

describe('brain.json is in sync with content/', () => {
  it('has one neuron per fragment, one vector per query, rune and echo', () => {
    expect(neurons.map((n) => n.node.id)).toEqual(knowledge.map((k) => k.id));
    expect(embeddedQueries.map((q) => q.query.id)).toEqual(queries.map((q) => q.id));
    expect(embeddedRunes.map((r) => r.rune.id)).toEqual(runes.map((r) => r.id));
    expect(embeddedEchoes.map((e) => e.rune.id)).toEqual(echoes.map((e) => e.id));
    expect(neurons[0]!.vec).toHaveLength(dims);
  });

  it('keeps neurons inside the brain volume and edges valid', () => {
    for (const n of neurons) {
      expect(Math.hypot(n.pos[0] / 0.6, n.pos[1] / 0.4, n.pos[2] / 0.74)).toBeLessThanOrEqual(1.01);
    }
    for (const [a, b, sim] of edges) {
      expect(a).toBeLessThan(b);
      expect(neurons[b]).toBeDefined();
      expect(sim).toBeGreaterThan(0);
    }
  });
});

describe('retrieval sanity', () => {
  const cases = embeddedQueries.flatMap((q) => LANGS.map((lang) => [q.query.id, lang, q] as const));

  it.each(cases)('%s (%s) hands the answer the fragments it cites', (_id, lang, { query, vec }) => {
    const { vector, final } = retrieve(vec, query.question[lang], lang);
    expect(vector).toHaveLength(SEARCH_K);
    const sources = final.map((c) => c.item.node.id);
    for (const cite of query.cites) expect(sources).toContain(cite);
  });

  it('places related ideas closer than unrelated ones', () => {
    const vec = (id: string) => neuronById(id).vec;
    expect(cosine(vec('rag-hybrid'), vec('rag-rrf'))).toBeGreaterThan(
      cosine(vec('rag-hybrid'), vec('about-stack')),
    );
  });
});
