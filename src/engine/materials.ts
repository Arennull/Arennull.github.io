import { glyphIndex } from './glyphs';

/** What a surface is made of decides which letters draw it. */
export const MATERIALS = [
  'sky',
  'grass',
  'forest',
  'rock',
  'snow',
  'water',
  'path',
  'stone',
  'wood',
  'roof',
  'fire',
] as const;
export type Material = (typeof MATERIALS)[number];

export const materialId = (material: Material) => MATERIALS.indexOf(material);

/** Steps from dark to bright, and different ways of writing each step. */
export const RAMP_STEPS = 8;
export const RAMP_VARIANTS = 4;

/** Four strings per material, each from dark to bright. */
export const RAMPS: Record<Material, [string, string, string, string]> = {
  sky: ['        ', '        ', '        ', '        '],
  grass: [' .,,;;ii', " ..,';vv", ' ,.:;"wv', " .,:';iw"],
  forest: ['.:%&&%#&', '.;&%&#%8', ':,%&8&%#', '.:&#%&&%'],
  rock: ['.:-=/x%#', '.,-~\\/%X', '`:_-/\\#%', '.;-=\\x#%'],
  snow: [" .'`-:*o", " .`',-:*", "  .'`:-+", " .',.-:o"],
  water: [' .-~~~=~', ' .~-~=~~', ' _.~~-~=', ' ._-~~~='],
  path: [' ..:.::o', " .`.:.':", ' .,.::.o', " ..,:'.:"],
  stone: ['.:|[]H##', '.:[]|=##', ',:=[]H#%', '.;]|[=##'],
  wood: ['.:|!|IHH', '.;||!lIH', '.:!|l|HI', '.:|l|!IH'],
  roof: ['.:^^AA^A', '.;^A^^AA', ':.A^^A^A', '.:^^A^AA'],
  fire: [".'^*%&@#", ",'*^&%#@", '.:^%*@&#', "'.*^%&#@"],
};

/** The ramps as a texture: one column per step, one row per material and variant. */
export function rampTexels(): Uint8Array {
  const rows = MATERIALS.flatMap((m) => RAMPS[m]);
  return Uint8Array.from(rows.flatMap((row) => [...row].map(glyphIndex)));
}
