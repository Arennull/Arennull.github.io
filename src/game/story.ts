/** What has happened so far. Pure: no rendering, no storage and no clock. */

export type NpcId = 'mara' | 'edric';
export type RubbingId = 'bridge' | 'grove' | 'lookout';
/** In the order the three pieces of the name have to be said. */
export const NAME_ORDER: readonly RubbingId[] = ['bridge', 'grove', 'lookout'];

/** The keeper of the stone sleeps until someone calls it by its name, or fights it. */
export type SentinelFate = 'asleep' | 'named' | 'broken';
export type StonePlace = 'guarded' | 'free' | 'carried' | 'placed';
export type LoafId = 'market' | 'workshop';

export interface Story {
  met: readonly NpcId[];
  rubbings: readonly RubbingId[];
  sentinel: SentinelFate;
  stone: StonePlace;
  /** Loaves already taken from where they lie, and loaves still in the bag. */
  loaves: readonly LoafId[];
  bread: number;
  health: number;
  ended: boolean;
}

export const FULL_HEALTH = 100;
export const LOAF_HEALS = 40;

export const newStory = (): Story => ({
  met: [],
  rubbings: [],
  sentinel: 'asleep',
  stone: 'guarded',
  loaves: [],
  bread: 0,
  health: FULL_HEALTH,
  ended: false,
});

export type StoryEvent =
  | { type: 'met'; npc: NpcId }
  | { type: 'rubbed'; id: RubbingId }
  | { type: 'sentinel_settled'; fate: 'named' | 'broken' }
  | { type: 'stone_taken' }
  | { type: 'stone_placed' }
  | { type: 'loaf_taken'; id: LoafId }
  | { type: 'loaf_eaten' }
  | { type: 'hurt'; amount: number }
  | { type: 'rested' }
  | { type: 'ended' };

const add = <T>(list: readonly T[], item: T) => (list.includes(item) ? list : [...list, item]);

/**
 * Applies one event. An event that makes no sense now (a second stone, a third fate)
 * returns the very same story, so nothing can be won or lost twice.
 */
export function advance(story: Story, event: StoryEvent): Story {
  switch (event.type) {
    case 'met':
      return story.met.includes(event.npc) ? story : { ...story, met: add(story.met, event.npc) };
    case 'rubbed':
      return story.rubbings.includes(event.id)
        ? story
        : { ...story, rubbings: add(story.rubbings, event.id) };
    case 'sentinel_settled':
      return story.sentinel === 'asleep'
        ? { ...story, sentinel: event.fate, stone: 'free' }
        : story;
    case 'stone_taken':
      return story.stone === 'free' ? { ...story, stone: 'carried' } : story;
    case 'stone_placed':
      return story.stone === 'carried' ? { ...story, stone: 'placed' } : story;
    case 'loaf_taken':
      return story.loaves.includes(event.id)
        ? story
        : { ...story, loaves: add(story.loaves, event.id), bread: story.bread + 1 };
    case 'loaf_eaten':
      return story.bread > 0 && story.health < FULL_HEALTH
        ? {
            ...story,
            bread: story.bread - 1,
            health: Math.min(FULL_HEALTH, story.health + LOAF_HEALS),
          }
        : story;
    case 'hurt':
      return { ...story, health: Math.max(0, story.health - Math.max(0, event.amount)) };
    case 'rested':
      return story.health === FULL_HEALTH ? story : { ...story, health: FULL_HEALTH };
    case 'ended':
      return story.stone === 'placed' && !story.ended ? { ...story, ended: true } : story;
  }
}

export const knowsName = (story: Story) => story.rubbings.length === NAME_ORDER.length;

export type Objective =
  | 'find_mara'
  | 'see_edric'
  | 'learn_name'
  | 'face_sentinel'
  | 'take_stone'
  | 'light_beacon'
  | 'return_to_mara'
  | 'explore';

/** What to do next. It follows from the story, so any order of play leads somewhere. */
export function objective(story: Story): Objective {
  if (story.ended) return 'explore';
  if (story.stone === 'placed') return 'return_to_mara';
  if (story.stone === 'carried') return 'light_beacon';
  if (story.stone === 'free') return 'take_stone';
  if (knowsName(story)) return 'face_sentinel';
  if (story.met.includes('edric') || story.rubbings.length > 0) return 'learn_name';
  return story.met.includes('mara') ? 'see_edric' : 'find_mara';
}

/** Saying the name: the three pieces, in order. */
export const isTheName = (said: readonly RubbingId[]) =>
  said.length === NAME_ORDER.length && said.every((id, i) => id === NAME_ORDER[i]);
