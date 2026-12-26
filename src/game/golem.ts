/** Seven does exactly what it is told, in the order it is told. */
export const CARDS = ['look', 'ask', 'open', 'carry', 'run', 'remember', 'cook', 'serve'] as const;
export type Card = (typeof CARDS)[number];

export const JOBS = ['supper', 'gate'] as const;
export type Job = (typeof JOBS)[number];

/** What each step needs to have happened first, and what goes wrong otherwise. */
interface Rule {
  needs: Card[];
  fault: Fault;
}

export type Fault =
  | 'servedNothing'
  | 'forgotWho'
  | 'openedBlind'
  | 'openedUnasked'
  | 'hitTheGate'
  | 'ran'
  | 'unfinished';

interface Task {
  cards: Card[];
  slots: number;
  /** The step that finishes the job. */
  goal: Card;
  rules: Partial<Record<Card, Rule[]>>;
}

export const TASKS: Record<Job, Task> = {
  // Memory: whoever it cooks for told it something once.
  supper: {
    cards: ['serve', 'cook', 'run', 'remember'],
    slots: 3,
    goal: 'serve',
    rules: {
      serve: [{ needs: ['cook'], fault: 'servedNothing' }],
      cook: [{ needs: ['remember'], fault: 'forgotWho' }],
    },
  },
  // Guardrails: some things cannot be undone, so someone has to say yes.
  gate: {
    cards: ['open', 'run', 'carry', 'look', 'ask'],
    slots: 4,
    goal: 'carry',
    rules: {
      open: [
        { needs: ['look'], fault: 'openedBlind' },
        { needs: ['ask'], fault: 'openedUnasked' },
      ],
      carry: [{ needs: ['open'], fault: 'hitTheGate' }],
    },
  },
};

export interface Outcome {
  /** Steps that went well before the end or the fault. */
  done: Card[];
  fault: Fault | null;
}

/** Runs the orders one by one, and stops at the first that goes wrong. */
export function runGolem(job: Job, orders: Card[]): Outcome {
  const { goal, rules } = TASKS[job];
  const done: Card[] = [];
  for (const card of orders) {
    if (card === 'run') return { done, fault: 'ran' };
    const broken = rules[card]?.find((rule) => rule.needs.some((need) => !done.includes(need)));
    if (broken) return { done, fault: broken.fault };
    done.push(card);
  }
  return { done, fault: done.includes(goal) ? null : 'unfinished' };
}
