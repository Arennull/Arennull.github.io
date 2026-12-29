import * as THREE from 'three';
import { glyphIndex } from './glyphs';

/** Steps from dark to bright, and ways of writing each of them. */
export const STEPS = 8;
export const WAYS = 8;

interface Stuff {
  /** Colour of its ink, and how much it rules over the one the light gives. */
  ink: string;
  rules: number;
  /** Times its light counts: what is dark by day must still be read by night. */
  gain: number;
  /** One line for each step of light, dark first; which letter of the line, by chance. */
  letters: readonly string[];
}
const DIRECT = Array<string>(STEPS).fill(' '.repeat(WAYS));

/**
 * What a thing is made of decides the letters that write it. Blades and flowers have none:
 * they are drawn as they are, thin as strokes of a pen, over the letters.
 */
export const STUFF = {
  sky: {
    ink: '#aab4e6',
    rules: 0.4,
    gain: 1,
    letters: [
      '        ',
      '        ',
      '   .    ',
      " . `  ' ",
      ".:'..`.+",
      '+*.+*+.*',
      'oc%O0*x&',
      '@#8%&$BQ',
    ],
  },
  earth: {
    ink: '#8f7f98',
    rules: 0.55,
    gain: 1.5,
    letters: [
      '        ',
      '   .    ',
      " .  ,  '",
      ".,`:' .-",
      ',:;.~-:_',
      'o:;=~cua',
      'oxc=s%ea',
      '%oO0#&8x',
    ],
  },
  turf: {
    ink: '#3fa56b',
    rules: 0.8,
    gain: 1.1,
    letters: [
      '        ',
      " ' ,  ` ",
      ",'`.;,/'",
      '/,\\;|\'"/',
      '/\\|v"(;/',
      'vV/\\|Yw)',
      'VWwY/|vM',
      'WVMYNXw#',
    ],
  },
  blade: { ink: '#3da468', rules: 0.8, gain: 1.9, letters: DIRECT },
  flower: { ink: '#dfe6ff', rules: 0.6, gain: 1.4, letters: DIRECT },
  rock: {
    ink: '#8c93b4',
    rules: 0.55,
    gain: 1.8,
    letters: [
      '        ',
      '  .  `  ',
      "-.:~'_.-",
      '_/\\-=~/\\',
      '\\/x=%7/L',
      'X%7Z#xN/',
      '%#NXM&8H',
      '#M@NW8&%',
    ],
  },
  stone: {
    ink: '#a9b0d2',
    rules: 0.5,
    gain: 1.9,
    letters: [
      '        ',
      "  . ' ` ",
      ".':;,`-.",
      '|/()[];|',
      'cvxsr[]l',
      'dpqbawoe',
      '8%&$QOBD',
      '#@M$W&NB',
    ],
  },
  wood: {
    ink: '#c08a58',
    rules: 0.45,
    gain: 2.6,
    letters: [
      '        ',
      ' .  : ! ',
      ':|.!:i|;',
      '|!il|I:!',
      'lI|!1tfj',
      'IHl|TEF1',
      'HIMNEFWK',
      'HMWNB#EH',
    ],
  },
  roof: {
    ink: '#7e88bd',
    rules: 0.55,
    gain: 3.2,
    letters: [
      '        ',
      ' . ^  - ',
      '-^.~_^-=',
      '=^~-^_=^',
      '=^A~v=^=',
      'AM=^NAmn',
      'MAWNM#mA',
      'MW#ANMBW',
    ],
  },
  leaf: {
    ink: '#4aa684',
    rules: 0.65,
    gain: 2.6,
    letters: [
      '        ',
      " .  ,  '",
      ",.';:`,.",
      "ov%c;s*'",
      'o0%cQes&',
      'QO08&%B6',
      '&8QB0%@$',
      '@&%#8Q$B',
    ],
  },
  water: { ink: '#7f8fc9', rules: 0.5, gain: 1, letters: DIRECT },
  people: {
    ink: '#d5d2ea',
    rules: 0.3,
    gain: 7,
    letters: [
      '  .  .  ',
      ".:';,.:'",
      ';:!i=+~/',
      'icvr=x+s',
      'xsneaoz3',
      'dpqbkhwm',
      '8B&$RDGH',
      '@#MW&$NB',
    ],
  },
  cloak: {
    ink: '#d8455c',
    rules: 0.6,
    gain: 6,
    letters: [
      ' . , . ,',
      ".:,;'.:,",
      '/|\\(/;)|',
      '/(|)\\/(l',
      'Vll|)(/Y',
      'YVHNM)WU',
      'WMVNHUYX',
      'WM#NBWMH',
    ],
  },
  glow: {
    ink: '#ffb066',
    rules: 0.15,
    gain: 1.2,
    letters: [
      " . ' `  ",
      ".'*^.:*'",
      '*^:+*;"^',
      '*%+x*o^&',
      '%&*#%8*&',
      '&#%@8&#%',
      '@#&%@$#@',
      '@@#@M@W@',
    ],
  },
} as const satisfies Record<string, Stuff>;

export type Kind = keyof typeof STUFF;
export const KINDS = Object.keys(STUFF) as Kind[];
/** The number of a kind, as it is written inside a shader. */
export const kind = (name: Kind): string => `${KINDS.indexOf(name)}.0`;

/** The letters as a picture: one column per step, and one row per kind and way. */
export function letterTexels(): Uint8Array {
  const texels = new Uint8Array(KINDS.length * WAYS * STEPS);
  KINDS.forEach((name, k) =>
    STUFF[name].letters.forEach((line, step) =>
      [...line].forEach((char, way) => {
        texels[(k * WAYS + way) * STEPS + step] = glyphIndex(char);
      }),
    ),
  );
  return texels;
}

/** The inks, as bright as they go, with how much each one rules in the fourth number. */
export const inks = (): THREE.Vector4[] =>
  KINDS.map((name) => {
    const { r, g, b } = new THREE.Color(STUFF[name].ink);
    const most = Math.max(r, g, b);
    return new THREE.Vector4(r / most, g / most, b / most, STUFF[name].rules);
  });
export const gains = (): number[] => KINDS.map((name) => STUFF[name].gain);

/**
 * The picture of the scene carries in its alpha what each point is made of. Nothing solid
 * needs it for anything else, and what is seen through leaves it as it was.
 */
export function installKinds(): void {
  THREE.ShaderChunk.opaque_fragment += /* glsl */ `
#ifdef KIND
  gl_FragColor.a = KIND;
#endif`;
}

/** Says what a material is made of. `is` may be worked out in the shader. */
export function made<T extends THREE.Material>(material: T, is: Kind | { glsl: string }): T {
  material.defines = {
    ...material.defines,
    KIND: typeof is === 'string' ? kind(is) : `(${is.glsl})`,
  };
  return material;
}

/** How to blend what is seen through, so that what is behind goes on being what it was. */
export const through = (adds: boolean) =>
  ({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: adds ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  }) satisfies THREE.MaterialParameters;
