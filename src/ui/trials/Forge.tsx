import { useCallback, useEffect, useRef, useState } from 'react';
import { BLOWS, PIECES } from '../../../content/trials';
import { NAMES } from '../../../content/story';
import { GLOWING, PUMPED, heatAt, strikeAt } from '../../game/forge';
import { useI18n } from '../../i18n';
import { play } from '../sfx';
import { useStage } from '../stage';
import { Trial, type TrialProps } from './Trial';

/** Full stack: four pieces, and none of them is a sword until the last one is done. */
export function Forge({ onDone, onLeave }: TrialProps) {
  const { t, lang } = useI18n();
  const { realm, reducedMotion } = useStage();
  const [piece, setPiece] = useState(0);
  const [pumped, setPumped] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const heat = useRef(0);
  const mark = useRef<HTMLElement>(null);
  const finished = piece === PIECES.length;

  const show = useCallback(
    (value: number) => {
      heat.current = value;
      realm?.setHeat(value);
      if (mark.current) mark.current.style.left = `${value * 100}%`;
    },
    [realm],
  );

  useEffect(() => {
    if (finished) return show(0.5);
    if (reducedMotion) return show(PUMPED[pumped]!);
    let frame = 0;
    const since = performance.now();
    const tick = (now: number) => {
      show(heatAt(Math.max(0, now - since) / 1000, piece));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [show, piece, finished, reducedMotion, pumped]);

  const strike = () => {
    const blow = strikeAt(heat.current);
    play(blow === 'good' ? 'hammer' : 'fail');
    realm?.strike(blow === 'good' ? 1 : 0.15);
    setPumped(0);
    if (blow !== 'good') return setSaid(BLOWS[blow][lang]);
    setSaid(PIECES[piece]!.done[lang]);
    setPiece(piece + 1);
  };

  return (
    <Trial id="forge" onLeave={onLeave}>
      <ol className="pieces">
        {PIECES.map(({ name, part }, i) => (
          <li key={part.en} className={i < piece ? 'ok' : i === piece ? 'now' : ''}>
            <b>{part[lang]}</b>
            <span>{name[lang]}</span>
            {i < piece && <span className="sr-only">{t.forge.done}</span>}
          </li>
        ))}
      </ol>
      <pre className="sword" aria-hidden>
        {[
          piece > 2 ? 'o=##' : piece > 0 ? '  --' : '    ',
          piece > 2 ? '{}' : '  ',
          piece > 1 ? '==============' : '              ',
          piece > 1 ? '>' : ' ',
        ].join('')}
        {finished ? '  *' : ''}
      </pre>
      {!finished && (
        <>
          <div className="heat" aria-hidden>
            <span
              className="zone"
              style={{
                left: `${GLOWING.from * 100}%`,
                width: `${(GLOWING.to - GLOWING.from) * 100}%`,
              }}
            />
            <i ref={mark} />
          </div>
          {reducedMotion && <p className="count">{t.forge.heats[pumped]}</p>}
          <div className="row">
            {reducedMotion && (
              <button
                type="button"
                onClick={() => setPumped((now) => Math.min(PUMPED.length - 1, now + 1))}
              >
                {t.forge.bellows}
              </button>
            )}
            <button type="button" className="main" autoFocus onClick={strike}>
              {t.forge.strike}
            </button>
          </div>
        </>
      )}
      <blockquote aria-live="polite">
        <b>{NAMES.bruna[lang]}</b>
        {said ?? (reducedMotion ? t.forge.calmHelp : t.forge.help)}
      </blockquote>
      {finished && (
        <button type="button" className="main" autoFocus onClick={onDone}>
          {t.talk.next}
        </button>
      )}
    </Trial>
  );
}
