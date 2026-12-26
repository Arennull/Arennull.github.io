import { useEffect, useRef, useState } from 'react';
import { RANKS } from '../../content/hero';
import {
  AWAKENING,
  CHAPTERS,
  CREDITS,
  EPILOGUE,
  OSWIN,
  OSWIN_LATER,
  PROLOGUE,
  REAL,
} from '../../content/story';
import { BURNING_LEVEL } from '../game/hero';
import { LETTER, type TrialId } from '../game/places';
import { useI18n } from '../i18n';
import { CONTACT } from '../i18n/strings';
import { play, setMusic } from './sfx';
import { Panel, useScene, useStage } from './stage';
import { Talk } from './Talk';

/** How the fires went out. */
export function Prologue({ onDone }: { onDone: () => void }) {
  const { t, lang } = useI18n();
  const [beat, setBeat] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  useScene({ kind: 'prologue', beat });
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  const next = () => {
    play('step');
    if (beat + 1 < PROLOGUE.length) setBeat(beat + 1);
    else onDone();
  };
  return (
    <section className="prologue">
      <p id="told" aria-live="polite">
        <span key={beat}>{PROLOGUE[beat]![lang]}</span>
      </p>
      <div className="talk-actions">
        <button type="button" className="quiet" onClick={onDone}>
          {t.talk.skip}
        </button>
        <button type="button" className="main" aria-describedby="told" ref={button} onClick={next}>
          {t.talk.next}
        </button>
      </div>
    </section>
  );
}

export function Awakening({ onDone }: { onDone: () => void }) {
  useScene({ kind: 'close' });
  return <Talk lines={AWAKENING} onDone={onDone} />;
}

export function Village({ told, onDone }: { told: boolean; onDone: () => void }) {
  useScene({ kind: 'place', id: 'village' });
  return <Talk lines={told ? OSWIN_LATER : OSWIN} onDone={onDone} />;
}

/** A fire has been lit: a peak answers, a letter appears and the tale steps aside for a moment. */
export function Found({
  id,
  level,
  onProjects,
  onDone,
}: {
  id: TrialId;
  /** The one this fire has just given, or null when it was already lit. */
  level: number | null;
  onProjects: () => void;
  onDone: () => void;
}) {
  const { t, lang } = useI18n();
  const [talked, setTalked] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useScene({ kind: 'answer', id });
  useEffect(() => play('kindle'), []);
  useEffect(() => {
    if (!talked) return;
    play('letter');
    button.current?.focus({ preventScroll: true });
  }, [talked]);

  if (!talked) return <Talk lines={CHAPTERS[id].outro} onDone={() => setTalked(true)} />;
  return (
    <Panel className="found" label={CHAPTERS[id].place[lang]}>
      <p className="letter" aria-hidden>
        {LETTER[id]}
      </p>
      <p className="found-letter">{t.found.letter(LETTER[id])}</p>
      {level !== null && (
        <p className="level-up">
          {t.maker.up(level, RANKS[level - 1]![lang])} {level === BURNING_LEVEL && t.maker.burns}
        </p>
      )}
      <div className="real">
        <h2>
          {t.found.real} · {CHAPTERS[id].skill[lang]}
        </h2>
        <p>{REAL[id][lang]}</p>
      </div>
      <div className="row">
        <button type="button" className="quiet" onClick={onProjects}>
          {t.found.see}
        </button>
        <button type="button" className="main" ref={button} onClick={onDone}>
          {t.found.go}
        </button>
      </div>
    </Panel>
  );
}

/** Seconds of silence while the peaks light up. */
const DAWN_SECONDS = 9;

export function Dawn({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const { realm, reducedMotion } = useStage();
  const quiet = realm !== null && !reducedMotion;
  const [ready, setReady] = useState(!quiet);
  useScene({ kind: 'dawn' });
  useEffect(() => {
    setMusic('dawn');
    play('kindle');
    if (!quiet) return;
    const wait = setTimeout(() => setReady(true), DAWN_SECONDS * 1000);
    return () => clearTimeout(wait);
  }, [quiet]);
  return (
    <section className="prologue">
      <div className="talk-actions">
        <button type="button" className={ready ? 'main' : 'quiet'} autoFocus onClick={onDone}>
          {ready ? t.talk.next : t.talk.skip}
        </button>
      </div>
    </section>
  );
}

export function Epilogue({ onDone }: { onDone: () => void }) {
  useScene({ kind: 'epilogue' });
  return <Talk lines={EPILOGUE} onDone={onDone} />;
}

/** Who is behind all this. */
export function Credits({ onProjects, onStay }: { onProjects: () => void; onStay: () => void }) {
  const { t, lang } = useI18n();
  const box = useRef<HTMLElement>(null);
  useScene({ kind: 'title' });
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <section className="credits" ref={box} tabIndex={-1}>
      <p>{CREDITS.lead[lang]}</p>
      <h1>{t.hero.name}</h1>
      <p className="role-line">{t.hero.role}</p>
      <p className="creed">{CREDITS.creed[lang]}</p>
      <div className="row">
        <a className="main" href={`mailto:${CONTACT.email}`}>
          {t.ending.contact}
        </a>
        <button type="button" onClick={onProjects}>
          {t.ending.chronicle}
        </button>
        <a href={CONTACT.github} target="_blank" rel="noreferrer">
          {t.ending.github}
        </a>
        <button type="button" onClick={onStay}>
          {t.ending.stay}
        </button>
      </div>
    </section>
  );
}
