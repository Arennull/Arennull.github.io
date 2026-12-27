import { describe, expect, it } from 'vitest';
import { BACKUP_KEY, load, parseSave, SAVE_KEY, store } from './save';
import { newStory } from './story';

function box(content: Record<string, string> = {}) {
  const data = new Map(Object.entries(content));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}
const game = { position: [1, 2, 3], yaw: 0.5, story: newStory(), played: 12 } as const;
const written = (change: (save: Record<string, unknown>) => void) => {
  const target = box();
  store(target, game);
  const save = JSON.parse(target.data.get(SAVE_KEY)!) as Record<string, unknown>;
  change(save);
  return JSON.stringify(save);
};

describe('saved games', () => {
  it('come back as they were left', () => {
    const target = box();
    expect(store(target, game)).toBe(true);
    const loaded = load(target);
    expect(loaded).toMatchObject({ kind: 'ok', save: game });
  });

  it('nothing stored is not an error', () => {
    expect(load(box())).toEqual({ kind: 'none' });
  });

  it.each([
    ['not json', '{oops'],
    ['another thing', '[1,2]'],
    ['no story', written((s) => delete s.story)],
    ['a broken position', written((s) => (s.position = [1, null, 3]))],
    ['more bread than there is', written((s) => ((s.story as { bread: number }).bread = 99))],
    [
      'a stone taken from a sleeping sentinel',
      written((s) => ((s.story as { stone: string }).stone = 'carried')),
    ],
  ])('%s is damaged, and is kept aside', (_, text) => {
    const target = box({ [SAVE_KEY]: text });
    expect(load(target)).toEqual({ kind: 'damaged' });
    expect(target.data.get(BACKUP_KEY)).toBe(text);
  });

  it('a save from a later version is not touched', () => {
    const text = written((s) => (s.schemaVersion = 7));
    const target = box({ [SAVE_KEY]: text });
    expect(load(target)).toEqual({ kind: 'newer' });
    expect(target.data.get(SAVE_KEY)).toBe(text);
  });

  it('unknown and repeated ids are dropped', () => {
    const text = written(
      (s) => ((s.story as { rubbings: string[] }).rubbings = ['grove', 'grove', 'moon']),
    );
    const loaded = parseSave(text);
    expect(loaded.kind === 'ok' && loaded.save.story.rubbings).toEqual(['grove']);
  });

  it('nobody comes back dead', () => {
    const loaded = parseSave(written((s) => ((s.story as { health: number }).health = 0)));
    expect(loaded.kind === 'ok' && loaded.save.story.health).toBe(100);
  });

  it('a browser that stores nothing does not stop the game', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {},
    };
    expect(load(blocked)).toEqual({ kind: 'none' });
    expect(store(blocked, game)).toBe(false);
  });
});
