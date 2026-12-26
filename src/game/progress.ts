import { restoreHero, type Hero } from './hero';
import { FIRES_NEEDED, TRIALS, TRUE_NAME, isTrial, type PlaceId, type TrialId } from './places';

export interface Progress {
  /** Who walks the valley, once the visitor has decided it. */
  hero: Hero | null;
  /** The prologue has been seen and the ember is awake. */
  awake: boolean;
  /** Oswin has told what the letters are for. */
  told: boolean;
  /** Fires lit, in the order the visitor lit them. */
  fires: TrialId[];
  won: boolean;
}

export type GameEvent =
  | { type: 'dress'; hero: Hero }
  | { type: 'wake' }
  | { type: 'tell' }
  | { type: 'light'; id: TrialId }
  | { type: 'win' }
  | { type: 'reset' };

export const newGame: Progress = {
  hero: null,
  awake: false,
  told: false,
  fires: [],
  won: false,
};

export function reduce(state: Progress, event: GameEvent): Progress {
  switch (event.type) {
    case 'dress':
      return { ...state, hero: event.hero };
    case 'wake':
      return { ...state, awake: true };
    case 'tell':
      return { ...state, told: true };
    case 'light':
      return state.fires.includes(event.id)
        ? state
        : { ...state, fires: [...state.fires, event.id] };
    case 'win':
      return { ...state, won: true };
    case 'reset':
      // The journey is forgotten, but not who made it.
      return { ...newGame, hero: state.hero };
  }
}

/** The name as far as it is known, with `null` where a letter is missing. */
export const knownName = ({ fires }: Progress): (string | null)[] =>
  TRIALS.map((id, i) => (fires.includes(id) ? TRUE_NAME[i]! : null));

export const summitOpen = ({ fires }: Progress) => fires.length >= FIRES_NEEDED;

/** Where to go next: whoever has not been asked is asked first, then the nearest fires. */
export function nextPlace(state: Progress): PlaceId {
  if (state.won) return 'hall';
  if (!state.told) return 'village';
  if (summitOpen(state)) return 'summit';
  const route: TrialId[] = ['forest', 'archive', 'forge', 'tower', 'golems'];
  return route.find((id) => !state.fires.includes(id)) ?? 'summit';
}

/** How much light is back, 0–1: it grows with every fire, and the last one brings the day. */
export const hopeOf = ({ fires, won }: Progress) => (won ? 1 : fires.length * 0.09);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Whatever was saved, made safe: anything unknown is dropped. */
export function restore(text: string | null): Progress {
  if (!text) return newGame;
  try {
    const saved: unknown = JSON.parse(text);
    if (!isObject(saved)) return newGame;
    const fires = Array.isArray(saved.fires) ? (saved.fires as PlaceId[]) : [];
    return {
      hero: restoreHero(saved.hero),
      awake: saved.awake === true,
      told: saved.told === true,
      fires: [...new Set(fires.filter(isTrial))],
      won: saved.won === true,
    };
  } catch {
    return newGame;
  }
}
