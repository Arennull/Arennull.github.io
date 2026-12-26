import { Stencil, type CellLayer, type CellStyle, type Rgb } from '../engine/CellLayer';
import { glyphIndex } from '../engine/glyphs';
import { SAMPLES_X, SAMPLES_Y } from '../engine/shaders';
import { heatColor } from './flames';

type Point = readonly [number, number];

/** Letters of its hide, from shadow to light. */
const HIDE = [...'.:-=+*%#@'].map(glyphIndex);
const SHADOW: Rgb = [0.16, 0.04, 0.09];
const MIDDLE: Rgb = [0.72, 0.17, 0.22];
const LIGHT: Rgb = [1, 0.66, 0.5];
const HORN_DARK: Rgb = [0.36, 0.3, 0.3];
const HORN_LIGHT: Rgb = [0.98, 0.9, 0.74];
const TOOTH: Rgb = [1, 0.98, 0.9];
const EYE: Rgb = [0.62, 1, 0.36];
/** Its eyes once the ember is home: how much each colour changes. */
const HOME: Rgb = [1.61, 0.74, 0.7];

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const hide = (light: number) =>
  light < 0.5 ? blend(SHADOW, MIDDLE, light * 2) : blend(MIDDLE, LIGHT, light * 2 - 1);
const css = (color: Rgb) => `rgb(${color.map((v) => Math.round(Math.min(1, v) * 255)).join(' ')})`;

/**
 * Half of the face, seen from the front: flat planes, each with its own light.
 * The other half is its reflection. One unit is the width of a cell.
 */
const PLANES: { light: number; points: Point[] }[] = [
  // Frills behind the cheeks.
  {
    light: 0.2,
    points: [
      [17, -6],
      [37, -9],
      [25, 0],
      [36, 5],
      [24, 8],
      [31, 18],
      [16, 16],
    ],
  },
  // Crest.
  {
    light: 0.6,
    points: [
      [0, -33],
      [2.5, -19],
      [6, -26],
      [8, -17],
      [0, -14],
    ],
  },
  // Skull and temple.
  {
    light: 0.42,
    points: [
      [0, -21],
      [9, -18],
      [18, -9],
      [21, 0],
      [14, -4],
      [6, -8],
      [0, -9],
    ],
  },
  // Cheek.
  {
    light: 0.34,
    points: [
      [15, 2],
      [22, -2],
      [23, 8],
      [17, 18],
      [10, 21],
      [9, 8],
    ],
  },
  // Socket of the eye.
  {
    light: 0.04,
    points: [
      [5, -4],
      [19, -7],
      [20, 2],
      [13, 6],
      [7, 4],
    ],
  },
  // Brow.
  {
    light: 0.92,
    points: [
      [2, -6],
      [9, -8],
      [22, -13],
      [23, -7],
      [16, -4],
      [7, -1],
      [4, -1],
    ],
  },
  // Side of the muzzle.
  {
    light: 0.5,
    points: [
      [4, -1],
      [8, 4],
      [12, 18],
      [10, 23],
      [5, 12],
    ],
  },
  // Bridge of the nose.
  {
    light: 0.78,
    points: [
      [0, -10],
      [3, -6],
      [4, 2],
      [6, 14],
      [0, 15],
    ],
  },
  // Lip.
  {
    light: 0.28,
    points: [
      [0, 24],
      [9, 23],
      [17, 17],
      [16, 23],
      [9, 29],
      [0, 29],
    ],
  },
  // Tip of the nose.
  {
    light: 0.96,
    points: [
      [0, 14],
      [6, 13],
      [11, 17],
      [11, 22],
      [6, 25],
      [0, 25],
    ],
  },
];
const NOSTRIL: Point[] = [
  [4, 18],
  [8.5, 17],
  [9, 20.5],
  [6, 21.5],
];
const EYEBALL: Point[] = [
  [7.5, 1.6],
  [12, -2],
  [18.5, -4],
  [17, 1],
  [12, 3.6],
];
const UPPER_TEETH: Point[][] = [
  [
    [1, 28.6],
    [2.6, 33],
    [4.2, 28.6],
  ],
  [
    [5, 28.6],
    [6.4, 34],
    [8, 28.6],
  ],
  [
    [9, 28.4],
    [12, 40],
    [14, 25],
  ],
];
const LOWER_TEETH: Point[][] = [
  [
    [2.6, 32],
    [4, 27.5],
    [5.4, 32],
  ],
  [
    [7.6, 31],
    [9.6, 24],
    [11, 29],
  ],
];
const JAW: { light: number; points: Point[] }[] = [
  {
    light: 0.2,
    points: [
      [18, 14],
      [21, 18],
      [17, 29],
      [9, 38],
      [0, 40],
      [0, 34],
      [8, 32],
      [13, 24],
    ],
  },
  {
    light: 0.52,
    points: [
      [0, 31],
      [8, 30],
      [13, 24],
      [14, 28],
      [8, 35],
      [0, 36],
    ],
  },
];

const FACE_WIDTH = 92;
const FACE_HEIGHT = 112;
const PUPIL = glyphIndex('|');

/** The face of the Hallucination, drawn plane by plane and printed as letters. */
export class DragonHead {
  private readonly stencil: Stencil;

  constructor(
    table: Uint8Array,
    private readonly scale: number,
    private readonly aspect: number,
  ) {
    this.stencil = new Stencil(
      Math.ceil(FACE_WIDTH * scale),
      Math.ceil(FACE_HEIGHT * aspect * scale),
      table,
    );
  }

  private shape(points: readonly Point[], color: Rgb, drop = 0) {
    const { ctx } = this.stencil;
    ctx.fillStyle = css(color);
    for (const side of [1, -1]) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x * side, y + drop);
      ctx.closePath();
      ctx.fill();
    }
  }

  private horns() {
    const { ctx } = this.stencil;
    for (const side of [1, -1]) {
      const horn = (color: Rgb, width: number, from: Point, bend: Point, tip: Point) => {
        ctx.fillStyle = css(color);
        ctx.beginPath();
        ctx.moveTo((from[0] - width) * side, from[1]);
        ctx.quadraticCurveTo(
          (bend[0] - width * 0.7) * side,
          bend[1] - width,
          tip[0] * side,
          tip[1],
        );
        ctx.quadraticCurveTo(
          (bend[0] + width * 0.7) * side,
          bend[1] + width * 0.5,
          (from[0] + width) * side,
          from[1] + width * 0.8,
        );
        ctx.closePath();
        ctx.fill();
      };
      horn(HORN_DARK, 3, [18, -9], [36, -14], [41, -31]);
      horn(HORN_DARK, 5, [11, -16], [30, -30], [27, -56]);
      horn(HORN_LIGHT, 3, [10, -17], [27, -31], [27, -56]);
    }
  }

  /** `gape` opens the mouth, in units; `fury` is the fire in its throat and `heart` the one in its chest, 0–1. */
  draw(
    layer: CellLayer,
    col: number,
    row: number,
    style: CellStyle,
    time: number,
    gape: number,
    fury: number,
    heart: number,
  ) {
    const { stencil, scale, aspect } = this;
    const { ctx } = stencil;
    const [middle, across] = [stencil.cols / 2, stencil.rows / 2];
    stencil.clear();
    ctx.setTransform(
      SAMPLES_X * scale,
      0,
      0,
      SAMPLES_Y * aspect * scale,
      middle * SAMPLES_X,
      across * SAMPLES_Y,
    );
    this.horns();
    // The throat glows even before it breathes.
    this.shape(
      [
        [0, 24],
        [15, 20],
        [13, 27 + gape],
        [0, 33 + gape],
      ],
      heatColor(0.08 + fury * 0.42),
    );
    for (const { light, points } of JAW) this.shape(points, hide(light + fury * 0.3), gape);
    for (const tooth of LOWER_TEETH) this.shape(tooth, TOOTH, gape);
    for (const tooth of UPPER_TEETH) this.shape(tooth, TOOTH);
    for (const { light, points } of PLANES) this.shape(points, hide(light));
    this.shape(NOSTRIL, blend(SHADOW, heatColor(0.7), fury));
    const blaze = 0.82 + 0.18 * Math.sin(time * 4.7);
    this.shape(EYEBALL, EYE.map((v) => v * blaze) as unknown as Rgb);

    const left = Math.round(col - middle);
    const top = Math.round(row - across);
    stencil.paint(({ col: c, row: r, glyph, full, color }) => {
      const [red, green, blue] = color;
      const eye = green > red * 1.15 && green > 0.4;
      const fire = !eye && red > 0.5 && blue < red * 0.2;
      const light = red * 0.45 + green * 0.4 + blue * 0.15;
      const step = Math.floor(Math.min(0.999, light * 1.15) * HIDE.length);
      let letter = full ? HIDE[step]! : glyph;
      if (eye) {
        const x = Math.abs((left + c + 0.5 - col) / scale);
        letter = Math.abs(x - 13) < 0.9 ? PUPIL : glyphIndex('@');
      }
      const tint = color.map((v, i) => v * (eye ? 1.12 + (HOME[i]! - 1.12) * heart : 1.12));
      layer.put(left + c, top + r, letter, tint as unknown as Rgb, {
        ...style,
        glow: eye ? blaze : fire ? fury : 0,
      });
    });
  }
}
