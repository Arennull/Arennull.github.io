import { describe, expect, it } from 'vitest';
import { ARCHIVE_ROUNDS } from '../../content/story';
import { askArchive, buildRound, SUGGESTED } from './pages';

describe('the Archive', () => {
  it.each(ARCHIVE_ROUNDS)('lays out every page that backs "%s", and some that do not', (id) => {
    const { pages, right } = buildRound(id);
    const ids = pages.map((n) => n.node.id);
    expect(right.every((cite) => ids.includes(cite))).toBe(true);
    expect(pages.length).toBeGreaterThan(right.length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lays them out in the same order every time', () => {
    const order = () => buildRound(ARCHIVE_ROUNDS[0]!).pages.map((n) => n.node.id);
    expect(order()).toEqual(order());
  });

  it('answers a suggested question with the pages it cites', () => {
    for (const { question, answer, cites } of SUGGESTED) {
      const reply = askArchive(question.es, 'es');
      expect(reply.answer).toBe(answer.es);
      expect(reply.pages.map((n) => n.node.id)).toEqual(cites);
    }
  });

  it('writes no answer for a free question, only its closest pages', () => {
    const { answer, pages } = askArchive('reranker', 'en');
    expect(answer).toBeNull();
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.length).toBeLessThanOrEqual(3);
  });

  it('knows when it does not know', () => {
    expect(askArchive('zzyzx qwrtp', 'en').pages).toEqual([]);
  });
});
