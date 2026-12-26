import { useEffect, useState } from 'react';
import {
  CLAIMS,
  FAREWELL,
  NAMING,
  RELEASE,
  SILENCE,
  SUMMIT,
  UNDOING,
  type Line,
} from '../../content/story';
import { FULL_LIGHT, judge, startDuel } from '../game/boss';
import { TRUE_NAME } from '../game/places';
import type { Progress } from '../game/progress';
import { useI18n } from '../i18n';
import { Letters } from './Hud';
import { play, setMusic } from './sfx';
import { Panel, useScene, useStage } from './stage';
import { Talk } from './Talk';

type Step =
  'arrive' | 'claims' | 'boast' | 'ask' | 'confess' | 'name' | 'farewell' | 'release' | 'undo';
/** The steps in which it rears up and shows the hole in its chest. */
const REARING: Step[] = ['confess', 'name', 'farewell', 'release', 'undo'];
/** Seconds the ember takes to get home. */
const HOMING_SECONDS = 2.6;

/** The Voice: beaten with sources, silenced with a question and freed with its name. */
export function Boss({
  progress,
  onDone,
  onLeave,
}: {
  progress: Progress;
  onDone: () => void;
  onLeave: () => void;
}) {
  const { realm } = useStage();
  const { t } = useI18n();
  const [step, setStep] = useState<Step>('arrive');
  useScene({ kind: 'boss', rear: REARING.includes(step) });
  useEffect(() => {
    setMusic('dragon');
    play('roar');
    realm?.roar();
  }, [realm]);

  return (
    <>
      <Duel step={step} setStep={setStep} progress={progress} onDone={onDone} />
      {step !== 'release' && step !== 'undo' && (
        <nav className="hud-top">
          <button type="button" onClick={onLeave}>
            {t.talk.leave}
          </button>
        </nav>
      )}
    </>
  );
}

function Duel({
  step,
  setStep,
  progress,
  onDone,
}: {
  step: Step;
  setStep: (step: Step) => void;
  progress: Progress;
  onDone: () => void;
}) {
  const { reducedMotion, realm } = useStage();
  const { lang } = useI18n();
  switch (step) {
    case 'arrive':
      return <Talk key={step} lines={SUMMIT} onDone={() => setStep('claims')} />;
    case 'claims':
      return <Claims onDone={() => setStep('boast')} />;
    case 'boast':
      return <Talk key={step} lines={SILENCE.boast} onDone={() => setStep('ask')} />;
    case 'ask':
      return <Questions onDone={() => setStep('confess')} />;
    case 'confess':
      return <Talk key={step} lines={SILENCE.confession} onDone={() => setStep('name')} />;
    case 'name':
      return <Naming progress={progress} onDone={() => setStep('farewell')} />;
    case 'farewell':
      return <Talk key={step} lines={FAREWELL} onDone={() => setStep('release')} />;
    case 'release':
      return (
        <section className="prologue">
          <button
            type="button"
            className="main release"
            autoFocus
            onClick={(e) => {
              e.currentTarget.disabled = true;
              play('letter');
              setMusic('dawn');
              realm?.wound({ heart: 1 });
              const wait = realm && !reducedMotion ? HOMING_SECONDS * 1000 : 0;
              setTimeout(() => setStep('undo'), wait);
            }}
          >
            {RELEASE[lang]}
          </button>
        </section>
      );
    case 'undo':
      return (
        <Talk
          key={step}
          lines={UNDOING}
          onLine={(i) => realm?.wound({ undone: [0.35, 0.65, 1][i]! })}
          onDone={onDone}
        />
      );
  }
}

/** First it tells beautiful things. Some are even true. */
function Claims({ onDone }: { onDone: () => void }) {
  const { t, lang } = useI18n();
  const { realm } = useStage();
  const [duel, setDuel] = useState(() => startDuel(CLAIMS.length));
  /** The last call, while its proof is on the table. */
  const [call, setCall] = useState<{ index: number; right: boolean; rested: boolean } | null>(null);
  const index = call?.index ?? duel.queue[0]!;
  const claim = CLAIMS[index]!;

  const decide = (holds: boolean) => {
    const right = holds === claim.holds;
    const next = judge(duel, right);
    setCall({ index, right, rested: !right && next.light === FULL_LIGHT });
    setDuel(next);
    if (right) {
      play('hit');
      realm?.wound({ wound: (next.settled / CLAIMS.length) * 0.92 }, true);
    } else {
      play('roar');
      realm?.roar();
    }
  };
  const next = () => {
    play('step');
    setCall(null);
    if (duel.queue.length === 0) onDone();
  };

  return (
    <Panel className="duel">
      <header>
        <b>{t.boss.claim}</b>
        <span
          className="light"
          role="img"
          aria-label={`${t.boss.light}: ${duel.light}/${FULL_LIGHT}`}
        >
          {Array.from({ length: FULL_LIGHT }, (_, i) => (
            <i key={i} className={i < duel.light ? 'lit' : ''}>
              {i < duel.light ? '(*)' : '( )'}
            </i>
          ))}
        </span>
      </header>
      <blockquote className={call ? (claim.holds ? 'true' : 'false') : ''}>
        “{claim.text[lang]}”
      </blockquote>
      <div aria-live="polite">
        {call && (
          <>
            <p className={`verdict ${call.right ? 'good' : ''}`}>
              {call.right ? t.boss.right : t.boss.wrong} {call.rested && t.boss.rest}
            </p>
            <p>{claim.proof[lang]}</p>
          </>
        )}
      </div>
      <div className="row">
        {call ? (
          // Keys keep these buttons apart: a double click must not carry over from one to another.
          <button key="next" type="button" className="main" autoFocus onClick={next}>
            {t.talk.next}
          </button>
        ) : (
          <>
            <button key="lie" type="button" onClick={() => decide(false)}>
              {t.boss.lie}
            </button>
            <button key="truth" type="button" onClick={() => decide(true)}>
              {t.boss.truth}
            </button>
          </>
        )}
      </div>
    </Panel>
  );
}

/** Then it begs for a question. There is one it has never been able to answer. */
function Questions({ onDone }: { onDone: () => void }) {
  const { lang, t } = useI18n();
  const { sum, king, night } = SILENCE.questions;
  const [answer, setAnswer] = useState<Line['text'] | null>(null);
  const [kings, setKings] = useState(0);
  return (
    <Panel className="duel" label={t.boss.ask}>
      <blockquote aria-live="polite">{answer ? `“${answer[lang]}”` : t.boss.ask}</blockquote>
      <div className="questions">
        <button
          type="button"
          onClick={() => {
            play('step');
            setAnswer(sum.answer);
          }}
        >
          {sum.ask[lang]}
        </button>
        <button
          type="button"
          onClick={() => {
            play('step');
            setAnswer(king.answers[kings % king.answers.length]!);
            setKings(kings + 1);
          }}
        >
          {king.ask[lang]}
        </button>
        <button
          type="button"
          className={kings > 0 ? 'main' : ''}
          onClick={() => {
            setMusic(null);
            onDone();
          }}
        >
          {night.ask[lang]}
        </button>
      </div>
    </Panel>
  );
}

function Naming({ progress, onDone }: { progress: Progress; onDone: () => void }) {
  const { lang, t } = useI18n();
  const { realm } = useStage();
  const [wrong, setWrong] = useState(false);
  return (
    <Panel className="duel" label={t.boss.chooses}>
      <Letters progress={progress} />
      <blockquote aria-live="polite">
        {wrong ? `“${NAMING.wrong.text[lang]}”` : NAMING.prompt[lang]}
      </blockquote>
      <div className="row names">
        {NAMING.choices.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              if (name === TRUE_NAME) {
                play('letter');
                realm?.wound({ heart: 0.3 }, true);
                return onDone();
              }
              play('fail');
              setWrong(true);
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </Panel>
  );
}
