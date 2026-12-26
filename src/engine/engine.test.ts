import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GLYPHS,
  LEVELS,
  REGIONS,
  TABLE_SIZE,
  buildShapeTable,
  glyphIndex,
  tableIndex,
} from './glyphs';
import { MATERIALS, RAMPS, RAMP_STEPS, RAMP_VARIANTS, rampTexels } from './materials';
import { mirror, parseArt } from './sprite';

describe('shape table', () => {
  /** Made-up ink: a slash, a low line and a full block, so no typeface is needed. */
  const coverage = new Float32Array(GLYPHS.length * REGIONS);
  coverage.set([0, 1, 0.5, 0.5, 1, 0], glyphIndex('/') * REGIONS);
  coverage.set([0, 0, 0, 0, 1, 1], glyphIndex('_') * REGIONS);
  coverage.set([1, 1, 1, 1, 1, 1], glyphIndex('#') * REGIONS);
  const table = buildShapeTable(coverage, '/_#');
  const pick = (quarters: number[]) => GLYPHS[table[tableIndex(quarters)]!];

  it('has one glyph for every way of filling a cell', () => {
    expect(table).toHaveLength(TABLE_SIZE);
    expect(tableIndex(new Array(REGIONS).fill(LEVELS - 1))).toBe(TABLE_SIZE - 1);
  });

  it('follows the outline, not just the amount of ink', () => {
    expect(pick([0, 4, 2, 2, 4, 0])).toBe('/');
    expect(pick([0, 0, 0, 0, 4, 4])).toBe('_');
    expect(pick([4, 4, 4, 4, 4, 4])).toBe('#');
    expect(pick([0, 0, 0, 0, 0, 0])).toBe(' ');
  });
});

describe('materials', () => {
  it('write every step of every ramp in plain ASCII', () => {
    for (const material of MATERIALS) {
      for (const ramp of RAMPS[material]) {
        expect(ramp).toHaveLength(RAMP_STEPS);
        for (const char of ramp) expect(GLYPHS).toContain(char);
      }
    }
    expect(rampTexels()).toHaveLength(MATERIALS.length * RAMP_VARIANTS * RAMP_STEPS);
  });
});

describe('drawings', () => {
  it('keeps letters and colours the same size, and mirrors slanted letters', () => {
    const { arm } = parseArt('=== arm\n/_\n(\n---\nab\nc');
    expect(arm).toEqual({ rows: ['/_', '( '], tint: ['ab', 'c '], width: 2, height: 2 });
    expect(mirror(arm!).rows).toEqual(['_\\', ' )']);
    expect(mirror(arm!).tint).toEqual(['ba', ' c']);
  });

  it('rejects a colour map that does not match', () => {
    expect(() => parseArt('=== arm\n/\n/\n---\na')).toThrow(/arm/);
  });

  it('has the traveller complete, with every letter coloured', () => {
    const drawings = parseArt(readFileSync('src/art/wanderer.txt', 'utf8'));
    for (const pose of ['back', 'front', 'side']) {
      for (const frame of [0, 1, 2]) {
        const drawing = drawings[`${pose}-${frame}`]!;
        expect([drawing.width, drawing.height]).toEqual([8, 10]);
        drawing.rows.forEach((row, y) =>
          [...row].forEach((char, x) => {
            if (char !== ' ')
              expect(drawing.tint[y]![x], `${pose}-${frame} ${x},${y}`).not.toBe(' ');
          }),
        );
      }
    }
  });
});
