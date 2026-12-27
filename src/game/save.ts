import type { Vec3 } from '../lib/types';
import {
  FULL_HEALTH,
  NAME_ORDER,
  newStory,
  type LoafId,
  type NpcId,
  type SentinelFate,
  type StonePlace,
  type Story,
} from './story';

export const SAVE_KEY = 'arennull.game.save.v1';
export const BACKUP_KEY = 'arennull.game.save.backup';
export const SCHEMA = 1;

export interface Save {
  schemaVersion: typeof SCHEMA;
  position: Vec3;
  yaw: number;
  story: Story;
  /** Seconds played. */
  played: number;
  savedAt: string;
}

export type Loaded =
  { kind: 'none' } | { kind: 'ok'; save: Save } | { kind: 'damaged' } | { kind: 'newer' };

type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const NPCS: readonly NpcId[] = ['mara', 'edric'];
const LOAVES: readonly LoafId[] = ['market', 'workshop'];
const FATES: readonly SentinelFate[] = ['asleep', 'named', 'broken'];
const PLACES: readonly StonePlace[] = ['guarded', 'free', 'carried', 'placed'];

/** The known ids of a list, each once. Null when it is not a list at all. */
function known<T extends string>(value: unknown, ids: readonly T[]): T[] | null {
  return Array.isArray(value) ? ids.filter((id) => value.includes(id)) : null;
}
const oneOf = <T extends string>(value: unknown, ids: readonly T[]): T | null =>
  ids.find((id) => id === value) ?? null;

function readStory(value: unknown): Story | null {
  if (!isFields(value)) return null;
  const met = known(value.met, NPCS);
  const rubbings = known(value.rubbings, NAME_ORDER);
  const loaves = known(value.loaves, LOAVES);
  const sentinel = oneOf(value.sentinel, FATES);
  const stone = oneOf(value.stone, PLACES);
  const { bread, health, ended } = value;
  if (!met || !rubbings || !loaves || !sentinel || !stone) return null;
  if (!isNumber(bread) || !Number.isInteger(bread) || bread < 0 || bread > loaves.length)
    return null;
  if (!isNumber(health) || typeof ended !== 'boolean') return null;
  // Combinations that cannot be reached by playing.
  if ((sentinel === 'asleep') !== (stone === 'guarded')) return null;
  if (ended && stone !== 'placed') return null;
  // Nobody comes back dead.
  const alive = health > 0 && health <= FULL_HEALTH ? health : FULL_HEALTH;
  return { ...newStory(), met, rubbings, loaves, sentinel, stone, bread, health: alive, ended };
}

/** Reads what was stored, trusting nothing. */
export function parseSave(text: string | null): Loaded {
  if (text === null) return { kind: 'none' };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: 'damaged' };
  }
  if (!isFields(value) || !isNumber(value.schemaVersion)) return { kind: 'damaged' };
  if (value.schemaVersion > SCHEMA) return { kind: 'newer' };
  const story = readStory(value.story);
  const { position, yaw, played, savedAt } = value;
  if (!story || !isNumber(yaw) || !Array.isArray(position) || position.length !== 3)
    return { kind: 'damaged' };
  const [x, y, z] = position as unknown[];
  if (!isNumber(x) || !isNumber(y) || !isNumber(z)) return { kind: 'damaged' };
  return {
    kind: 'ok',
    save: {
      schemaVersion: SCHEMA,
      position: [x, y, z],
      yaw,
      story,
      played: isNumber(played) && played >= 0 ? played : 0,
      savedAt: typeof savedAt === 'string' ? savedAt : '',
    },
  };
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Loads the game. A save that cannot be used is kept aside, never thrown away. */
export function load(store: Store): Loaded {
  try {
    const text = store.getItem(SAVE_KEY);
    const loaded = parseSave(text);
    if (text !== null && loaded.kind !== 'ok') store.setItem(BACKUP_KEY, text);
    return loaded;
  } catch {
    return { kind: 'none' };
  }
}

/** False when the browser refuses to store it: the game goes on, but it has to be told. */
export function store(target: Store, save: Omit<Save, 'schemaVersion' | 'savedAt'>): boolean {
  try {
    const full: Save = { schemaVersion: SCHEMA, ...save, savedAt: new Date().toISOString() };
    target.setItem(SAVE_KEY, JSON.stringify(full));
    return true;
  } catch {
    return false;
  }
}
