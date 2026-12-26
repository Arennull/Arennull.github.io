import { useEffect, useMemo, useState } from 'react';
import { queries } from '../../../content/queries';
import { CONTENDERS, GOLDEN, SCALES } from '../../../content/trials';
import { NAMES } from '../../../content/story';
import { CONTENDER_IDS, heaviest, weighAll, type Contender } from '../../game/scales';
import { useI18n } from '../../i18n';
import { LANGS } from '../../lib/types';
import { play } from '../sfx';
import { useStage } from '../stage';
import { Trial, type TrialProps } from './Trial';

type Step = 'few' | 'all' | 'golden' | 'choose' | 'done';
/** Eight questions in one language, then in all three. */
const FEW_CASES = queries.length;
const ALL_CASES = queries.length * LANGS.length;

/** Evaluation: a draw with a few cases is not a draw, and a good line is not a good result. */
export function Tower({ onDone, onLeave }: TrialProps) {
  const { t, lang } = useI18n();
  const { realm } = useStage();
  const weights = useMemo(() => weighAll(), []);
  const [step, setStep] = useState<Step>('few');
  const [weighed, setWeighed] = useState<Contender[]>([]);
  const [said, setSaid] = useState(SCALES.first);
  const [golden, setGolden] = useState<'boast' | 'let' | 'weighed'>('boast');
  const scores = step === 'few' ? weights.few : weights.all;
  const everyone = weighed.length === CONTENDER_IDS.length;

  useEffect(() => () => realm?.weigh(0), [realm]);

  const weigh = (id: Contender) => {
    play('hammer');
    const top = Math.max(...Object.values(scores));
    // The heaviest brings its pan right down; the rest, less the more they miss.
    realm?.weigh(1 - (top - scores[id]) * 9);
    if (!weighed.includes(id)) setWeighed([...weighed, id]);
  };
  const more = () => {
    play('choose');
    setStep('all');
    setWeighed([]);
    setSaid(SCALES.second);
    realm?.weigh(0);
  };
  const name = (id: Contender) => {
    const right = heaviest(weights.all).includes(id);
    play(right ? 'hit' : 'fail');
    setSaid(right ? SCALES.right : SCALES.wrong);
    if (right) setStep('done');
  };

  return (
    <Trial id="tower" onLeave={onLeave}>
      <blockquote aria-live="polite">
        <b>{NAMES.dorn[lang]}</b>
        {step === 'golden' && golden !== 'boast' ? GOLDEN[golden][lang] : said[lang]}
      </blockquote>
      {step === 'golden' ? (
        <div className="contender golden">
          <b>{GOLDEN.name[lang]}</b>
          <p>{GOLDEN.boast[lang]}</p>
          <div className="row">
            {golden !== 'weighed' && (
              <>
                <button
                  type="button"
                  disabled={golden === 'let'}
                  onClick={() => {
                    play('fail');
                    setGolden('let');
                  }}
                >
                  {t.tower.let}
                </button>
                <button
                  type="button"
                  className="main"
                  onClick={() => {
                    play('hammer');
                    realm?.weigh(-1);
                    setGolden('weighed');
                  }}
                >
                  {t.tower.weigh}
                </button>
              </>
            )}
            {golden === 'weighed' && (
              <button type="button" className="main" autoFocus onClick={() => setStep('choose')}>
                {t.talk.next}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <p className="count">
            {step === 'choose'
              ? t.tower.choose
              : t.tower.cases(step === 'few' ? FEW_CASES : ALL_CASES)}
          </p>
          <ul className="contenders">
            {CONTENDER_IDS.map((id) => {
              const shown = weighed.includes(id) || step === 'choose' || step === 'done';
              const choosing = step === 'choose';
              return (
                <li key={id}>
                  <button
                    type="button"
                    className="contender"
                    disabled={step === 'done'}
                    onClick={() => (choosing ? name(id) : weigh(id))}
                  >
                    <b>{CONTENDERS[id].name[lang]}</b>
                    <span>{CONTENDERS[id].boast[lang]}</span>
                    <strong>
                      {shown ? `${Math.round(scores[id] * 100)} %` : '?'}
                      <small>{t.tower.recall}</small>
                    </strong>
                  </button>
                </li>
              );
            })}
          </ul>
          {step === 'few' && everyone && (
            <div className="row">
              <button
                type="button"
                onClick={() => {
                  play('fail');
                  setSaid(SCALES.hasty);
                }}
              >
                {t.tower.declare}
              </button>
              <button type="button" className="main" onClick={more}>
                {t.tower.more}
              </button>
            </div>
          )}
          {step === 'all' && everyone && (
            <button type="button" className="main" onClick={() => setStep('golden')}>
              {t.talk.next}
            </button>
          )}
          {step === 'done' && (
            <button type="button" className="main" autoFocus onClick={onDone}>
              {t.talk.next}
            </button>
          )}
        </>
      )}
    </Trial>
  );
}
