import { describe, expect, it } from 'vitest';
import {
  advance,
  isTheName,
  NAME_ORDER,
  newStory,
  objective,
  type Story,
  type StoryEvent,
} from './story';

const play = (events: StoryEvent[], from: Story = newStory()) => events.reduce(advance, from);
const rubs: StoryEvent[] = NAME_ORDER.map((id) => ({ type: 'rubbed', id }));

describe('the errand of the beacon', () => {
  it('leads step by step from the village to the light', () => {
    const steps: [StoryEvent[], string][] = [
      [[], 'find_mara'],
      [[{ type: 'met', npc: 'mara' }], 'see_edric'],
      [[{ type: 'met', npc: 'edric' }], 'learn_name'],
      [rubs, 'face_sentinel'],
      [[{ type: 'sentinel_settled', fate: 'named' }], 'take_stone'],
      [[{ type: 'stone_taken' }], 'light_beacon'],
      [[{ type: 'stone_placed' }], 'return_to_mara'],
      [[{ type: 'ended' }], 'explore'],
    ];
    let story = newStory();
    for (const [events, next] of steps) {
      story = play(events, story);
      expect(objective(story)).toBe(next);
    }
  });

  it('can be finished without having spoken to anyone', () => {
    const story = play([
      { type: 'sentinel_settled', fate: 'broken' },
      { type: 'stone_taken' },
      { type: 'stone_placed' },
      { type: 'ended' },
    ]);
    expect(story.ended).toBe(true);
    expect(story.met).toEqual([]);
  });

  it('meeting people late does not take the errand backwards', () => {
    const story = play([
      { type: 'sentinel_settled', fate: 'broken' },
      { type: 'stone_taken' },
      { type: 'met', npc: 'mara' },
      { type: 'met', npc: 'edric' },
    ]);
    expect(objective(story)).toBe('light_beacon');
  });

  it('gives nothing twice', () => {
    const loaf: StoryEvent = { type: 'loaf_taken', id: 'market' };
    const once = play([loaf]);
    expect(once.bread).toBe(1);
    expect(advance(once, loaf)).toBe(once);
    const eaten = play([{ type: 'hurt', amount: 50 }, { type: 'loaf_eaten' }, loaf], once);
    expect(eaten.bread).toBe(0);
    expect(eaten.health).toBe(90);
  });

  it('ignores what makes no sense yet', () => {
    const story = newStory();
    for (const event of [
      { type: 'stone_taken' },
      { type: 'stone_placed' },
      { type: 'ended' },
      { type: 'loaf_eaten' },
    ] as StoryEvent[])
      expect(advance(story, event)).toBe(story);
  });

  it('the fate of the sentinel is decided once', () => {
    const story = play([{ type: 'sentinel_settled', fate: 'named' }]);
    expect(advance(story, { type: 'sentinel_settled', fate: 'broken' })).toBe(story);
  });

  it('health stays within its limits', () => {
    expect(play([{ type: 'hurt', amount: 500 }]).health).toBe(0);
    expect(play([{ type: 'hurt', amount: -20 }]).health).toBe(100);
    const eaten = play([
      { type: 'loaf_taken', id: 'market' },
      { type: 'hurt', amount: 10 },
      { type: 'loaf_eaten' },
    ]);
    expect(eaten.health).toBe(100);
  });

  it('the name only counts whole and in order', () => {
    expect(isTheName(NAME_ORDER)).toBe(true);
    expect(isTheName([...NAME_ORDER].reverse())).toBe(false);
    expect(isTheName(NAME_ORDER.slice(0, 2))).toBe(false);
  });
});
