import { describe, expect, it } from 'vitest';
import { actionOf, ACTIONS, DEFAULT_KEYS, DEFAULTS, parseSettings, rebind } from './settings';

describe('settings', () => {
  it('survives anything that was stored', () => {
    for (const text of [null, '', '{', '[]', '7', 'null', '{"volume":3,"keys":[1]}'])
      expect(parseSettings(text)).toMatchObject({ ...DEFAULTS });
    const odd = parseSettings('{"volume":{"music":9,"master":"x"},"sensitivity":-4,"textSize":7}');
    expect(odd.volume.music).toBe(1);
    expect(odd.volume.master).toBe(DEFAULTS.volume.master);
    expect(odd.sensitivity).toBe(0.3);
    expect(odd.textSize).toBe(1);
  });

  it('comes back as it was stored', () => {
    const mine = {
      ...DEFAULTS,
      quality: 'low' as const,
      calm: true,
      keys: rebind(DEFAULT_KEYS, 'attack', 'KeyK'),
    };
    expect(parseSettings(JSON.stringify(mine))).toEqual(mine);
  });

  it('two actions never share a key, and none is left without', () => {
    const keys = rebind(DEFAULT_KEYS, 'attack', DEFAULT_KEYS.interact);
    expect(keys.attack).toBe('KeyE');
    expect(keys.interact).toBe('KeyF');
    expect(new Set(Object.values(keys)).size).toBe(ACTIONS.length);
  });

  it('the keys to get out and the arrows cannot be taken', () => {
    for (const code of ['Escape', 'KeyP', 'ControlLeft', 'AltRight', 'MetaLeft', 'ArrowUp'])
      expect(rebind(DEFAULT_KEYS, 'eat', code)).toBe(DEFAULT_KEYS);
    expect(actionOf(rebind(DEFAULT_KEYS, 'forward', 'KeyI'), 'ArrowUp')).toBe('forward');
  });
});
