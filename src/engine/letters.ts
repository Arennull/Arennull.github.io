/**
 * The letters cut in the stones of the valley. Latin ones, so anyone can read them, but
 * with straight strokes only: a chisel does not turn corners. Drawn on a grid of 4 x 6.
 */
type Stroke = readonly (readonly [number, number])[];

const LETTERS: Record<string, readonly Stroke[]> = {
  A: [
    [
      [0, 6],
      [2, 0],
      [4, 6],
    ],
    [
      [1, 4],
      [3, 3.4],
    ],
  ],
  B: [
    [
      [0, 0],
      [0, 6],
      [3.4, 4.6],
      [0.2, 2.9],
      [3, 1.4],
      [0, 0],
    ],
  ],
  D: [
    [
      [0, 0],
      [0, 6],
      [3.6, 3],
      [0, 0],
    ],
  ],
  E: [
    [
      [3.2, 0],
      [0, 0.7],
      [0, 5.3],
      [3.2, 6],
    ],
    [
      [0, 3],
      [2.6, 3],
    ],
  ],
  F: [
    [
      [0, 6],
      [0, 0],
      [3.4, 1.2],
    ],
    [
      [0, 2.4],
      [2.8, 3.4],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 6],
    ],
    [
      [4, 0],
      [4, 6],
    ],
    [
      [0, 2.4],
      [4, 3.6],
    ],
  ],
  I: [
    [
      [2, 0],
      [2, 6],
    ],
  ],
  L: [
    [
      [0.4, 0],
      [0.4, 6],
      [3.6, 5],
    ],
  ],
  M: [
    [
      [0, 6],
      [0, 0],
      [2, 2.8],
      [4, 0],
      [4, 6],
    ],
  ],
  N: [
    [
      [0, 6],
      [0, 0],
    ],
    [
      [0, 1.4],
      [4, 4.6],
    ],
    [
      [4, 0],
      [4, 6],
    ],
  ],
  O: [
    [
      [2, 0],
      [0, 3],
      [2, 6],
      [4, 3],
      [2, 0],
    ],
  ],
  R: [
    [
      [0, 6],
      [0, 0],
      [3.4, 1.5],
      [0.2, 3],
      [3.6, 6],
    ],
  ],
  S: [
    [
      [3.4, 0.6],
      [0.4, 1.8],
      [3.4, 4.2],
      [0.4, 5.6],
    ],
  ],
  T: [
    [
      [2, 6],
      [2, 0],
    ],
    [
      [0, 1.6],
      [2, 0],
      [4, 1.6],
    ],
  ],
  U: [
    [
      [0, 0],
      [0, 4.4],
      [2, 6],
      [4, 4.4],
      [4, 0],
    ],
  ],
  V: [
    [
      [0, 0],
      [2, 6],
      [4, 0],
    ],
  ],
  // Two that belong to nobody's alphabet: the light and the river.
  '*': [
    [
      [2, 0],
      [2, 6],
    ],
    [
      [0, 1.4],
      [4, 4.6],
    ],
    [
      [4, 1.4],
      [0, 4.6],
    ],
  ],
  '~': [
    [
      [0, 2],
      [1.3, 1],
      [2.7, 3],
      [4, 2],
    ],
    [
      [0, 5],
      [1.3, 4],
      [2.7, 6],
      [4, 5],
    ],
  ],
};
export const ALPHABET = Object.keys(LETTERS).join('');
export const canCarve = (text: string) => [...text].every((letter) => letter in LETTERS);

type Pen = CanvasRenderingContext2D;

/** One letter in a box, with a hand that trembles always the same way. */
export function carve(pen: Pen, letter: string, x: number, y: number, w: number, h: number) {
  const strokes = LETTERS[letter];
  if (!strokes) throw new Error(`There is no letter for ${letter}`);
  let shake = letter.charCodeAt(0);
  const near = () => ((shake = (shake * 73 + 41) % 101) / 101 - 0.5) * 0.16;
  pen.lineCap = 'round';
  pen.lineJoin = 'miter';
  for (const stroke of strokes) {
    pen.beginPath();
    for (const [sx, sy] of stroke)
      pen.lineTo(x + ((sx + near()) / 4) * w, y + ((sy + near()) / 6) * h);
    pen.stroke();
  }
}

/** Words cut one under another on a tall panel, white on black. */
export function carvePanel(lines: readonly string[], width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, width, height);
  pen.strokeStyle = '#fff';
  const longest = Math.max(...lines.map((line) => line.length));
  const cell = Math.min(width / (longest + 0.8), height / (lines.length * 1.75 + 0.4) / 1.35);
  pen.lineWidth = cell * 0.13;
  const top = (height - lines.length * cell * 1.75 + cell * 0.4) / 2;
  lines.forEach((line, row) => {
    const left = (width - line.length * cell) / 2;
    [...line].forEach((letter, i) => {
      if (letter !== ' ')
        carve(
          pen,
          letter,
          left + (i + 0.18) * cell,
          top + row * cell * 1.75,
          cell * 0.64,
          cell * 1.35,
        );
    });
  });
  return canvas;
}

export const ATLAS = { columns: 5, rows: 4 } as const;
/** Every letter in a grid, for the ones that fly. */
export function carveAtlas(cell = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS.columns * cell;
  canvas.height = ATLAS.rows * cell;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.strokeStyle = '#fff';
  pen.lineWidth = cell * 0.09;
  [...ALPHABET].forEach((letter, i) => {
    const x = (i % ATLAS.columns) * cell;
    const y = Math.floor(i / ATLAS.columns) * cell;
    carve(pen, letter, x + cell * 0.26, y + cell * 0.16, cell * 0.48, cell * 0.68);
  });
  return canvas;
}
