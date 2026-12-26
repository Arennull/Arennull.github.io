/** The five guardians, in the order their letters spell the name. */
export const TRIALS = ['forge', 'tower', 'archive', 'forest', 'golems'] as const;
export type TrialId = (typeof TRIALS)[number];

/** Everywhere the map can take the traveller. */
export const PLACES = [...TRIALS, 'village', 'hall', 'summit'] as const;
export type PlaceId = (typeof PLACES)[number];

/** The true name of the Voice. Each guardian hid one letter of it. */
export const TRUE_NAME = 'IGNAR';
export const LETTER = Object.fromEntries(TRIALS.map((id, i) => [id, TRUE_NAME[i]!])) as Record<
  TrialId,
  string
>;

/** Fires needed before anyone dares to climb to the great beacon. */
export const FIRES_NEEDED = 3;

export const isTrial = (id: PlaceId): id is TrialId => (TRIALS as readonly string[]).includes(id);
