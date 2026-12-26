/** Who the visitor is in the tale: chosen before it begins, and changed whenever they like. */
export interface Hero {
  name: string;
  helm: Helm;
  weapon: Weapon;
  metal: Metal;
  color: Color;
  emblem: Emblem;
  oath: Oath;
}

export const HELMS = ['plume', 'wings', 'horns', 'crown', 'hood'] as const;
export const WEAPONS = ['sword', 'axe', 'hammer', 'spear'] as const;
export const METALS = ['steel', 'gold', 'copper', 'night'] as const;
export const COLORS = ['crimson', 'azure', 'emerald', 'violet', 'amber', 'ivory'] as const;
export const EMBLEMS = ['flame', 'star', 'moon', 'tree', 'tower'] as const;
export const OATHS = ['ask', 'measure', 'remember', 'build'] as const;
export type Helm = (typeof HELMS)[number];
export type Weapon = (typeof WEAPONS)[number];
export type Metal = (typeof METALS)[number];
export type Color = (typeof COLORS)[number];
export type Emblem = (typeof EMBLEMS)[number];
export type Oath = (typeof OATHS)[number];

/** Everything that is picked from a list. */
export type Trait = Exclude<keyof Hero, 'name'>;
export const CHOICES: { readonly [T in Trait]: readonly Hero[T][] } = {
  helm: HELMS,
  weapon: WEAPONS,
  metal: METALS,
  color: COLORS,
  emblem: EMBLEMS,
  oath: OATHS,
};
const TRAITS = Object.keys(CHOICES) as Trait[];

type Rgb = readonly [number, number, number];

export const METAL_INK: Record<Metal, Rgb> = {
  steel: [0.72, 0.78, 0.88],
  gold: [0.96, 0.74, 0.32],
  copper: [0.88, 0.5, 0.32],
  night: [0.3, 0.31, 0.42],
};

/** The cloth, and what is embroidered on it. */
export const COLOR_INK: Record<Color, { cloth: Rgb; mark: Rgb }> = {
  crimson: { cloth: [0.86, 0.14, 0.16], mark: [1, 0.86, 0.5] },
  azure: { cloth: [0.16, 0.4, 0.96], mark: [0.94, 0.97, 1] },
  emerald: { cloth: [0.1, 0.62, 0.34], mark: [1, 0.9, 0.56] },
  violet: { cloth: [0.56, 0.24, 0.88], mark: [1, 0.88, 0.62] },
  amber: { cloth: [0.96, 0.6, 0.12], mark: [0.28, 0.08, 0.05] },
  ivory: { cloth: [0.92, 0.88, 0.78], mark: [0.66, 0.1, 0.12] },
};

/** Seven by seven: the same drawing goes on the cape, the shield and the page. */
export const EMBLEM_SIZE = 7;
export const EMBLEM_ART: Record<Emblem, readonly string[]> = {
  flame: ['...#...', '...##..', '..###..', '.##.##.', '.#...#.', '.##.##.', '..###..'],
  star: ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'],
  moon: ['..###..', '.###...', '###....', '###....', '###....', '.###...', '..###..'],
  tree: ['...#...', '..###..', '.#####.', '..###..', '.#####.', '#######', '...#...'],
  tower: ['.#.#.#.', '.#####.', '..###..', '..#.#..', '..###..', '..###..', '.#####.'],
};
export const marked = (emblem: Emblem, col: number, row: number) =>
  EMBLEM_ART[emblem][row]?.[col] === '#';

export const NAME_LENGTH = 16;

/** One line, no odd spaces and not too long. It can be empty: whoever asks decides then. */
export const cleanName = (text: string) =>
  [
    ...text
      .replace(/[\p{C}{}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, NAME_LENGTH)
    .join('');

export const defaultHero = (name: string): Hero => ({
  name,
  helm: 'plume',
  weapon: 'sword',
  metal: 'steel',
  color: 'crimson',
  emblem: 'flame',
  oath: 'ask',
});

const pick = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length)]!;

export const randomHero = (names: readonly string[], random: () => number): Hero => ({
  name: pick(names, random),
  helm: pick(HELMS, random),
  weapon: pick(WEAPONS, random),
  metal: pick(METALS, random),
  color: pick(COLORS, random),
  emblem: pick(EMBLEMS, random),
  oath: pick(OATHS, random),
});

/** A hero that was saved, or null if anything in it is not known. */
export function restoreHero(saved: unknown): Hero | null {
  if (typeof saved !== 'object' || saved === null) return null;
  const found = saved as Record<string, unknown>;
  const name = typeof found.name === 'string' ? cleanName(found.name) : '';
  if (!name) return null;
  if (!TRAITS.every((trait) => (CHOICES[trait] as readonly unknown[]).includes(found[trait]))) {
    return null;
  }
  return { ...(found as unknown as Hero), name };
}

/** From 1, when nothing is lit, to 7, when the dragon is free. */
export const levelOf = ({ fires, won }: { fires: readonly unknown[]; won: boolean }) =>
  1 + fires.length + (won ? 1 : 0);
export const TOP_LEVEL = 7;
/** From this level on the weapon burns. */
export const BURNING_LEVEL = 4;
