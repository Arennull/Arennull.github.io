import { useEffect, useRef, useState } from 'react';
import { CARD_TEXT, FAULTS, JOB_TEXT } from '../../../content/trials';
import { NAMES } from '../../../content/story';
import { JOBS, TASKS, runGolem, type Card, type Outcome } from '../../game/golem';
import { useI18n } from '../../i18n';
import { play } from '../sfx';
import { useStage } from '../stage';
import { Trial, type TrialProps } from './Trial';

const STEP_SECONDS = 0.75;

/** Agents: tools in the right order, memory first, and permission for what cannot be undone. */
export function Golems({ onDone, onLeave }: TrialProps) {
  const { t, lang } = useI18n();
  const { realm, reducedMotion } = useStage();
  const [number, setNumber] = useState(0);
  const [orders, setOrders] = useState<Card[]>([]);
  /** Step being carried out, or null while nothing moves. */
  const [step, setStep] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const job = JOBS[number]!;
  const { cards, slots } = TASKS[job];
  const { title, order, done } = JOB_TEXT[job];
  const success = outcome !== null && outcome.fault === null;
  const base = number / JOBS.length;

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => () => realm?.raise(0), [realm]);

  const add = (card: Card) => {
    if (orders.length >= slots || step !== null) return;
    play('step');
    setOutcome(null);
    setOrders([...orders, card]);
  };
  const go = () => {
    const result = runGolem(job, orders);
    const steps = result.done.length + (result.fault ? 1 : 0);
    const walk = (i: number) => {
      if (i < steps) {
        setStep(i);
        play('hammer');
        realm?.raise(base + ((i + 1) / slots / JOBS.length) * (result.done.length > i ? 1 : 0));
        timer.current = setTimeout(() => walk(i + 1), reducedMotion ? 0 : STEP_SECONDS * 1000);
        return;
      }
      setStep(null);
      setOutcome(result);
      play(result.fault ? 'fail' : 'hit');
      realm?.raise(result.fault ? base : base + 1 / JOBS.length, true);
    };
    setOutcome(null);
    walk(0);
  };
  const next = () => {
    if (number + 1 === JOBS.length) return onDone();
    setNumber(number + 1);
    setOrders([]);
    setOutcome(null);
  };

  return (
    <Trial id="golems" onLeave={onLeave}>
      <h3>{title[lang]}</h3>
      <blockquote aria-live="polite">
        <b>{NAMES.seven[lang]}</b>
        {success ? done[lang] : order[lang]}
      </blockquote>
      <ol className="orders" aria-label={t.golems.orders}>
        {Array.from({ length: slots }, (_, i) => {
          const card = orders[i];
          const failed =
            outcome?.fault && i === outcome.done.length && outcome.fault !== 'unfinished';
          const state =
            step === i ? 'now' : failed ? 'off' : outcome && i < outcome.done.length ? 'ok' : '';
          return (
            <li key={i} className={state}>
              {card ? (
                <button
                  type="button"
                  disabled={step !== null || success}
                  onClick={() => {
                    setOrders(orders.filter((_, n) => n !== i));
                    setOutcome(null);
                  }}
                >
                  {CARD_TEXT[card][lang]}
                </button>
              ) : (
                <span>{t.golems.empty}</span>
              )}
            </li>
          );
        })}
      </ol>
      {success ? (
        <button type="button" className="main" autoFocus onClick={next}>
          {number + 1 === JOBS.length ? t.talk.next : t.golems.next}
        </button>
      ) : (
        <>
          <ul className="runes">
            {cards.map((card) => (
              <li key={card}>
                <button
                  type="button"
                  disabled={orders.includes(card) || step !== null || orders.length >= slots}
                  onClick={() => add(card)}
                >
                  {CARD_TEXT[card][lang]}
                </button>
              </li>
            ))}
          </ul>
          <div className="row">
            <button
              type="button"
              disabled={orders.length === 0 || step !== null}
              onClick={() => {
                setOrders([]);
                setOutcome(null);
              }}
            >
              {t.golems.clear}
            </button>
            <button
              type="button"
              className="main"
              disabled={orders.length === 0 || step !== null}
              onClick={go}
            >
              {t.golems.go}
            </button>
          </div>
          <p className="verdict" aria-live="polite">
            {outcome?.fault ? FAULTS[outcome.fault][lang] : t.golems.help}
          </p>
        </>
      )}
    </Trial>
  );
}
