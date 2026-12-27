/** What each person can change. Kept apart from the game itself. */

export const SETTINGS_KEY = 'arennull.game.settings.v1';

export const QUALITIES = ['low', 'normal', 'high'] as const;
export type Quality = (typeof QUALITIES)[number];

export const ACTIONS = [
  'forward',
  'back',
  'left',
  'right',
  'run',
  'interact',
  'attack',
  'block',
  'dodge',
  'eat',
  'journal',
] as const;
export type Action = (typeof ACTIONS)[number];
export type Keys = Record<Action, string>;

/** Physical keys (`KeyboardEvent.code`), so the hand rests the same on every layout. */
export const DEFAULT_KEYS: Keys = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  run: 'ShiftLeft',
  interact: 'KeyE',
  attack: 'KeyF',
  block: 'KeyQ',
  dodge: 'Space',
  eat: 'KeyC',
  journal: 'KeyJ',
};
/** Always there, whatever is changed: nobody can lock themselves out. */
export const FIXED_KEYS: Readonly<Record<string, Action>> = {
  ArrowUp: 'forward',
  ArrowDown: 'back',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ShiftRight: 'run',
  Enter: 'interact',
  Tab: 'journal',
};
const RESERVED = new Set([
  'Escape',
  'Enter',
  'Tab',
  // Pausing, and what browsers and systems keep for themselves.
  'KeyP',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'F5',
  'F11',
  'F12',
  ...Object.keys(FIXED_KEYS),
]);

export const MIXES = ['master', 'music', 'ambience', 'effects', 'interface'] as const;
export type Mix = (typeof MIXES)[number];

export interface Settings {
  /** Null: it is chosen by how the machine does. */
  quality: Quality | null;
  volume: Record<Mix, number>;
  muted: boolean;
  /** 1 is the usual. */
  sensitivity: number;
  invertY: boolean;
  shake: boolean;
  /** Null: whatever the system says. */
  calm: boolean | null;
  textSize: 1 | 1.2 | 1.45;
  keys: Keys;
}

export const DEFAULTS: Settings = {
  quality: null,
  volume: { master: 0.8, music: 0.6, ambience: 0.8, effects: 0.85, interface: 0.6 },
  muted: false,
  sensitivity: 1,
  invertY: false,
  shake: true,
  calm: null,
  textSize: 1,
  keys: DEFAULT_KEYS,
};

type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null;
const within = (v: unknown, min: number, max: number, or: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : or;
const flag = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);

export const canBind = (code: string) => code !== '' && !RESERVED.has(code);

/** Gives a key to an action. Whoever had it takes the old one: no action is left without. */
export function rebind(keys: Keys, action: Action, code: string): Keys {
  if (!canBind(code)) return keys;
  const other = ACTIONS.find((a) => keys[a] === code);
  const next = { ...keys, [action]: code };
  if (other && other !== action) next[other] = keys[action];
  return next;
}

/** Reads what was stored, trusting nothing. */
export function parseSettings(text: string | null): Settings {
  let value: unknown = null;
  try {
    value = text === null ? null : JSON.parse(text);
  } catch {
    // Whatever it was, the defaults are better.
  }
  if (!isFields(value)) return DEFAULTS;
  const volume = isFields(value.volume) ? value.volume : {};
  const stored = isFields(value.keys) ? value.keys : {};
  let keys = DEFAULT_KEYS;
  for (const action of ACTIONS) {
    const code = stored[action];
    if (typeof code === 'string') keys = rebind(keys, action, code);
  }
  return {
    quality: QUALITIES.find((q) => q === value.quality) ?? null,
    volume: Object.fromEntries(
      MIXES.map((mix) => [mix, within(volume[mix], 0, 1, DEFAULTS.volume[mix])]),
    ) as Record<Mix, number>,
    muted: flag(value.muted, DEFAULTS.muted),
    sensitivity: within(value.sensitivity, 0.3, 2.5, DEFAULTS.sensitivity),
    invertY: flag(value.invertY, DEFAULTS.invertY),
    shake: flag(value.shake, DEFAULTS.shake),
    calm: typeof value.calm === 'boolean' ? value.calm : null,
    textSize: ([1, 1.2, 1.45] as const).find((s) => s === value.textSize) ?? 1,
    keys,
  };
}

export const actionOf = (keys: Keys, code: string): Action | undefined =>
  ACTIONS.find((a) => keys[a] === code) ?? FIXED_KEYS[code];

/** How a key is called on screen. */
export function keyName(code: string): string {
  const letter = /^(?:Key|Digit)(.)$/.exec(code)?.[1];
  if (letter) return letter;
  const names: Record<string, string> = {
    Space: '␣',
    ShiftLeft: '⇧',
    ShiftRight: '⇧',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
  };
  return names[code] ?? code;
}
