import { describe, expect, it } from 'vitest';
import { GLOWING, heatAt, PUMPED, strikeAt } from './forge';

describe('the Forge', () => {
  it('tells a cold blow from a good one and a burnt one', () => {
    expect(strikeAt(GLOWING.from - 0.01)).toBe('cold');
    expect(strikeAt((GLOWING.from + GLOWING.to) / 2)).toBe('good');
    expect(strikeAt(GLOWING.to + 0.01)).toBe('burnt');
  });

  it('gives time to react: the metal glows for a fifth of a second at least', () => {
    for (let piece = 0; piece < 4; piece++) {
      let run = 0;
      let longest = 0;
      for (let s = 0; s < 10; s += 0.01) {
        run = strikeAt(heatAt(s, piece)) === 'good' ? run + 0.01 : 0;
        longest = Math.max(longest, run);
      }
      expect(longest).toBeGreaterThan(0.2);
    }
  });

  it('has one good step for whoever pumps by hand', () => {
    expect(PUMPED.filter((heat) => strikeAt(heat) === 'good')).toHaveLength(1);
  });
});
