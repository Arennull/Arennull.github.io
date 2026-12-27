export type Lang = 'en' | 'es';
export const LANGS: Lang[] = ['en', 'es'];
export type L10n = Record<Lang, string>;

/** East, height and south, in metres. North is -z. */
export type Vec3 = readonly [x: number, y: number, z: number];
/** A place on the ground: east and south, in metres. */
export type Spot = readonly [x: number, z: number];
