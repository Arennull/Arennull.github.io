import type { L10n } from '../lib/types';
import type { NpcId, Story, StoryEvent } from './story';

export type Speaker = NpcId | 'narrator';

export interface Line {
  who: Speaker;
  text: L10n;
}

export interface Choice {
  /** What the traveller says. */
  text: L10n;
  goto: string;
}

export interface TalkNode {
  lines: readonly Line[];
  /** Either the traveller answers, or it goes on by itself, or it is over. */
  choices?: readonly Choice[];
  next?: string;
  /** What this makes true, once it has been heard. */
  brings?: readonly StoryEvent[];
}

export interface Talk {
  start: (story: Story) => string;
  nodes: Readonly<Record<string, TalkNode>>;
}

/** Where a conversation is. */
export interface TalkState {
  node: string;
  line: number;
}

export const begin = (talk: Talk, story: Story): TalkState => ({
  node: talk.start(story),
  line: 0,
});

export function nodeOf(talk: Talk, state: TalkState): TalkNode {
  const node = talk.nodes[state.node];
  if (!node) throw new Error(`No such part of the conversation: ${state.node}`);
  return node;
}

export interface TalkStep {
  /** Null when the conversation is over. */
  state: TalkState | null;
  events: readonly StoryEvent[];
}

const NOTHING: readonly StoryEvent[] = [];

/** Waiting for an answer: on the last line of a part that offers some. */
export function offered(talk: Talk, state: TalkState): readonly Choice[] {
  const node = nodeOf(talk, state);
  return state.line >= node.lines.length - 1 ? (node.choices ?? []) : [];
}

/** Moves on, with the answer when there is one to give. */
export function proceed(talk: Talk, state: TalkState, answer?: number): TalkStep {
  const node = nodeOf(talk, state);
  if (state.line < node.lines.length - 1) {
    return { state: { ...state, line: state.line + 1 }, events: NOTHING };
  }
  const choices = offered(talk, state);
  const goto = choices.length > 0 ? choices[answer ?? -1]?.goto : node.next;
  // Without an answer it keeps waiting.
  if (choices.length > 0 && !goto) return { state, events: NOTHING };
  return { state: goto ? { node: goto, line: 0 } : null, events: node.brings ?? NOTHING };
}
