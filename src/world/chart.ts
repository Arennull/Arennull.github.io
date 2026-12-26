import { ground, noise, riverX, roadDistance, slope } from './terrain';

/** Metres the map shows on each side. */
export const SPAN = { x: [-112, 112], z: [-128, 128] } as const;

/** The valley seen from above, drawn with letters: north is up. */
export function drawMap(cols: number, rows: number): string {
  const [west, east] = SPAN.x;
  const [north, south] = SPAN.z;
  const [stepX, stepZ] = [(east - west) / cols, (south - north) / rows];
  const lines: string[] = [];
  for (let row = 0; row < rows; row++) {
    let line = '';
    for (let col = 0; col < cols; col++) {
      const [x, z] = [west + (col + 0.5) * stepX, north + (row + 0.5) * stepZ];
      const height = ground(x, z);
      const grain = noise(x * 0.9, z * 0.9);
      if (Math.abs(x - riverX(z)) < 5.5) line += (row + col) % 2 ? '~' : '-';
      else if (roadDistance(x, z) < 2.4) line += '.';
      else if (height > 34) line += col % 2 ? '\\' : '/';
      else if (height > 17 || slope(x, z) > 0.9) line += grain > 0.45 ? '^' : ' ';
      else if (noise(x * 0.028 + 9, z * 0.028 + 3) > 0.58 && grain > 0.4)
        line += grain > 0.6 ? 'A' : 't';
      else line += grain > 0.86 ? ',' : ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}
