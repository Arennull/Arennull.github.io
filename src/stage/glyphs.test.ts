import { describe, expect, it } from 'vitest';
import { buildShapeTable, glyphIndex, GLYPHS, TABLE_SIDE, tableIndex } from './glyphs';
import { KINDS, letterTexels, STEPS, STUFF, WAYS } from './kinds';

describe('the letters', () => {
  /** Made-up ink: a slash, a low line and a full block, so no typeface is needed. */
  const coverage = new Float32Array(GLYPHS.length * 6);
  coverage.set([0, 1, 0.5, 0.5, 1, 0], glyphIndex('/') * 6);
  coverage.set([0, 0, 0, 0, 1, 1], glyphIndex('_') * 6);
  coverage.set([1, 1, 1, 1, 1, 1], glyphIndex('#') * 6);
  const table = buildShapeTable(coverage, '/_#');
  const pick = (quarters: number[]) => GLYPHS[table[tableIndex(quarters)]!];

  it('follow the edge of things, and not only how much there is', () => {
    expect(pick([0, 4, 2, 2, 4, 0])).toBe('/');
    expect(pick([0, 0, 0, 0, 4, 4])).toBe('_');
    expect(pick([4, 4, 4, 4, 4, 4])).toBe('#');
    expect(pick([0, 0, 0, 0, 0, 0])).toBe(' ');
    expect(tableIndex([4, 4, 4, 4, 4, 4])).toBe(TABLE_SIDE ** 2 - 1);
  });

  it('every kind has all its steps and ways, in plain ASCII', () => {
    for (const name of KINDS) {
      expect(STUFF[name].letters, name).toHaveLength(STEPS);
      for (const line of STUFF[name].letters) expect(line, name).toHaveLength(WAYS);
    }
    const texels = letterTexels();
    const stone = KINDS.indexOf('stone');
    expect(GLYPHS[texels[(stone * WAYS + 1) * STEPS + 7]!]).toBe('@');
  });
});
