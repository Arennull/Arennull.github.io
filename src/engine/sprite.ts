/** One drawing: a letter per cell, and the key of its colour in the same place. */
export interface Drawing {
  rows: string[];
  /** Same size as `rows`. A space means the cell is see-through. */
  tint: string[];
  width: number;
  height: number;
}

const FRAME = /^=== (.+)$/;
const TINT = /^---(?: (\S+))?$/;

const fill = (row: string, colour: string) =>
  row.replace(/\S(?:.*\S)?/, (solid) => colour.repeat(solid.length));

const pad = (rows: string[], width: number) => rows.map((row) => row.padEnd(width));

/**
 * Reads a drawing file. Each drawing starts with `=== name`; after `---` comes
 * its colour map. A cell that is blank but has a colour is solid and dark.
 * `--- abc` instead gives one colour to each row, from its first letter to its last.
 */
export function parseArt(text: string): Record<string, Drawing> {
  const drawings: Record<string, Drawing> = {};
  let name: string | null = null;
  let art: string[] = [];
  let tint: string[] = [];
  let target = art;

  const close = () => {
    if (name === null) return;
    while (art.length > 0 && art.at(-1)!.trim() === '' && art.length > tint.length) art.pop();
    if (art.length !== tint.length) {
      throw new Error(`"${name}" has ${art.length} rows of letters and ${tint.length} of colour.`);
    }
    const width = Math.max(...art.map((r) => r.length), ...tint.map((r) => r.length));
    drawings[name] = {
      rows: pad(art, width),
      tint: pad(tint, width),
      width,
      height: art.length,
    };
  };

  for (const line of text.replace(/\r/g, '').replace(/\n+$/, '').split('\n')) {
    const frame = FRAME.exec(line);
    if (frame) {
      close();
      name = frame[1]!;
      art = [];
      tint = [];
      target = art;
    } else if (TINT.test(line)) {
      target = tint;
      const colours = TINT.exec(line)![1];
      if (colours) tint.push(...art.map((row, i) => fill(row, colours[i] ?? ' ')));
    } else {
      target.push(line);
    }
  }
  close();
  return drawings;
}

const MIRROR: Record<string, string> = Object.fromEntries(
  ['/\\', '()', '<>', '[]', '{}', 'bd', 'pq', "`'", 'LJ'].flatMap(([a, b]) => [
    [a, b],
    [b, a],
  ]) as [string, string][],
);

const flipRow = (row: string) => [...row].reverse().join('');

/** The same drawing facing the other way. */
export function mirror(drawing: Drawing): Drawing {
  return {
    ...drawing,
    rows: drawing.rows.map((row) => [...flipRow(row)].map((c) => MIRROR[c] ?? c).join('')),
    tint: drawing.tint.map(flipRow),
  };
}
