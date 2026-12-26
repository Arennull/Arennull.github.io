import { describe, expect, it } from 'vitest';
import { BAR, TUNES, type TuneId } from './sfx';

describe.each(Object.keys(TUNES) as TuneId[])('the tune of the %s', (id) => {
  const { melody, bass, drum } = TUNES[id];

  it('has whole bars, and a low note for each of them', () => {
    expect(melody.length % BAR).toBe(0);
    expect(bass).toHaveLength(melody.length / BAR);
    for (const step of drum) expect(step).toBeLessThan(BAR);
  });

  it('stays within the range of a lute', () => {
    for (const note of [...melody.filter(Boolean), ...bass]) {
      expect(note).toBeGreaterThan(60);
      expect(note).toBeLessThan(800);
    }
  });
});
