import { describe, expect, it } from 'vitest';
import { talkWith } from '../../content/dialogue';
import { LANGS } from '../lib/types';
import { begin, nodeOf, offered, proceed, type Talk } from './dialogue';
import { advance, NAME_ORDER, newStory, type NpcId, type Story, type StoryEvent } from './story';

const NPCS: NpcId[] = ['mara', 'edric'];

/** Every story that can be reached by playing, found by trying everything. */
function reachable(): Story[] {
  const moves: StoryEvent[] = [
    { type: 'met', npc: 'mara' },
    { type: 'met', npc: 'edric' },
    ...NAME_ORDER.map((id): StoryEvent => ({ type: 'rubbed', id })),
    { type: 'sentinel_settled', fate: 'named' },
    { type: 'sentinel_settled', fate: 'broken' },
    { type: 'stone_taken' },
    { type: 'stone_placed' },
    { type: 'ended' },
  ];
  const seen = new Map<string, Story>();
  const key = (s: Story) =>
    JSON.stringify([[...s.met].sort(), [...s.rubbings].sort(), s.sentinel, s.stone, s.ended]);
  const pending = [newStory()];
  for (let story = pending.pop(); story; story = pending.pop()) {
    if (seen.has(key(story))) continue;
    seen.set(key(story), story);
    pending.push(...moves.map((move) => advance(story, move)));
  }
  return [...seen.values()];
}

/** Every way a conversation can go, and what each one brings. */
function endings(talk: Talk, story: Story): StoryEvent[][] {
  const out: StoryEvent[][] = [];
  const walk = (state: ReturnType<typeof begin>, events: StoryEvent[], depth: number) => {
    if (depth > 60) throw new Error('This conversation never ends');
    const answers = offered(talk, state);
    for (let i = 0; i < Math.max(1, answers.length); i++) {
      const next = proceed(talk, state, i);
      const all = [...events, ...next.events];
      if (next.state) walk(next.state, all, depth + 1);
      else out.push(all);
    }
  };
  walk(begin(talk, story), [], 0);
  return out;
}

describe('conversations', () => {
  const stories = reachable();

  it('always end, whatever has happened and whatever is answered', () => {
    expect(stories.length).toBeGreaterThan(60);
    for (const npc of NPCS)
      for (const story of stories)
        expect(endings(talkWith(npc, story), story).length).toBeGreaterThan(0);
  });

  it('every answer to Mara at the end finishes the chapter', () => {
    for (const story of stories.filter((s) => s.stone === 'placed' && !s.ended))
      for (const events of endings(talkWith('mara', story), story))
        expect(events.reduce(advance, story).ended).toBe(true);
  });

  it('a first meeting is always remembered', () => {
    for (const npc of NPCS)
      for (const story of stories.filter((s) => s.sentinel === 'asleep'))
        for (const events of endings(talkWith(npc, story), story))
          expect(events.reduce(advance, story).met).toContain(npc);
  });

  it('waits for an answer instead of choosing one', () => {
    const talk = talkWith('mara', newStory());
    let state = begin(talk, newStory());
    while (offered(talk, state).length === 0) state = proceed(talk, state).state!;
    expect(proceed(talk, state).state).toEqual(state);
  });

  it('are written in every language, in short sentences', () => {
    for (const npc of NPCS) {
      const talk = talkWith(npc, newStory());
      for (const id of Object.keys(talk.nodes)) {
        const node = nodeOf(talk, { node: id, line: 0 });
        for (const lang of LANGS)
          for (const { text } of [...node.lines, ...(node.choices ?? [])]) {
            expect(text[lang].trim()).not.toBe('');
            expect(text[lang].length).toBeLessThan(110);
          }
      }
    }
  });
});
