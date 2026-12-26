import { useCallback, useEffect, useRef, useState } from 'react';
import { fillIn } from '../../content/hero';
import { NAMES, type Line } from '../../content/story';
import { useTyped } from '../hooks';
import { useI18n } from '../i18n';
import { PORTRAITS } from './portraits';
import { play } from './sfx';
import { Panel, useStage } from './stage';

/** People talking, one line at a time. */
export function Talk({
  lines,
  onDone,
  onLine,
}: {
  lines: Line[];
  onDone: () => void;
  /** Called with the number of each line as it comes up. */
  onLine?: (index: number) => void;
}) {
  const { t, lang } = useI18n();
  const { reducedMotion, hero } = useStage();
  const [index, setIndex] = useState(0);
  const [whole, setWhole] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const line = lines[Math.min(index, lines.length - 1)]!;
  const text = fillIn(line.text[lang], hero, lang);
  const typed = useTyped(text, !reducedMotion && !whole, String(index));
  const saying = typed.length < text.length;

  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  useEffect(() => onLine?.(index), [onLine, index]);

  const next = useCallback(() => {
    if (saying) return setWhole(true);
    play('step');
    setWhole(false);
    if (index + 1 < lines.length) setIndex(index + 1);
    else onDone();
  }, [saying, index, lines.length, onDone]);

  return (
    <Panel className={`talk talk-${line.who}`}>
      <pre className="portrait" aria-hidden>
        {PORTRAITS[line.who].slice(1)}
      </pre>
      <div className="said" onClick={next}>
        <b className="speaker">{NAMES[line.who][lang]}</b>
        <p>
          <span id="said" className="sr-only" aria-live="polite">
            {text}
          </span>
          <span aria-hidden>
            {typed}
            <span className="unsaid">{text.slice(typed.length)}</span>
          </span>
        </p>
      </div>
      <div className="talk-actions">
        {lines.length > 2 && index + 1 < lines.length && (
          <button type="button" className="quiet" onClick={onDone}>
            {t.talk.skip}
          </button>
        )}
        <button type="button" className="main" aria-describedby="said" ref={button} onClick={next}>
          {t.talk.next}
        </button>
      </div>
    </Panel>
  );
}
