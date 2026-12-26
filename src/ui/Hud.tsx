import { useEffect, useRef } from 'react';
import { RANKS } from '../../content/hero';
import { CHAPTERS } from '../../content/story';
import { TOP_LEVEL, levelOf } from '../game/hero';
import { FIRES_NEEDED, isTrial, type PlaceId } from '../game/places';
import { knownName, nextPlace, summitOpen, type Progress } from '../game/progress';
import { useI18n } from '../i18n';
import type { RealmState } from '../world/Realm';
import { Crest } from './Crest';
import { useScene, useStage } from './stage';

const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

export function usePlaceName() {
  const { t, lang } = useI18n();
  return (id: PlaceId) =>
    isTrial(id)
      ? CHAPTERS[id].place[lang]
      : t.places[id as Exclude<PlaceId, keyof typeof CHAPTERS>];
}

/** The name of the dragon, as far as it is known. */
export function Letters({ progress }: { progress: Progress }) {
  const { t } = useI18n();
  const name = knownName(progress);
  return (
    <p
      className="letters"
      role="img"
      aria-label={`${t.hud.letters}: ${name.map((c) => c ?? t.hud.missing).join(', ')}`}
    >
      {name.map((letter, i) => (
        <span key={i} className={letter ? 'lit' : ''}>
          {letter ?? '·'}
        </span>
      ))}
    </p>
  );
}

/** Name, rank and how far it is to the next one. It opens the knight's looks. */
function Plate({ progress, onOpen }: { progress: Progress; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const { hero } = useStage();
  const level = levelOf(progress);
  return (
    <button type="button" className="plate" onClick={onOpen}>
      <Crest emblem={hero.emblem} color={hero.color} />
      <span>
        <b>{hero.name}</b>
        <small>
          {t.maker.level(level)} · {RANKS[level - 1]![lang]}
        </small>
        <u aria-hidden>
          <i style={{ width: `${((level - 1) / (TOP_LEVEL - 1)) * 100}%` }} />
        </u>
      </span>
    </button>
  );
}

/** What is on screen while walking: where to go, and what can be done here. */
export function Hud({
  progress,
  state,
  busy,
  onEnter,
  onTravel,
  onMap,
  onProjects,
  onTitle,
  onHero,
}: {
  progress: Progress;
  state: RealmState;
  /** Something else is open on top. */
  busy: boolean;
  onEnter: (id: PlaceId) => void;
  onTravel: (id: PlaceId) => void;
  onMap: () => void;
  onProjects: () => void;
  onTitle: () => void;
  onHero: () => void;
}) {
  const { t } = useI18n();
  const { realm, touch } = useStage();
  const nameOf = usePlaceName();
  const goal = nextPlace(progress);
  useScene({ kind: 'walk' });
  useEffect(() => realm?.setGoal(goal), [realm, goal]);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) frame.current?.focus({ preventScroll: true });
  }, []);

  // Without the picture there is no walking: the traveller is always where the story needs him.
  const near = realm ? state.near : goal;
  const arrived = near === goal;
  const closed = near === 'summit' && !summitOpen(progress) && !progress.won;

  useEffect(() => {
    if (busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.code === 'KeyE' && near && !closed) onEnter(near);
      if (e.code === 'KeyM') onMap();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, near, closed, onEnter, onMap]);

  return (
    <div className="hud" ref={frame} tabIndex={-1}>
      <nav className="hud-top">
        <button type="button" onClick={onTitle}>
          {t.hud.menu}
        </button>
        <Plate progress={progress} onOpen={onHero} />
        <Letters progress={progress} />
        <button type="button" onClick={onMap}>
          {t.hud.map}
          {!touch && <kbd>M</kbd>}
        </button>
        <button type="button" className="hud-projects" onClick={onProjects}>
          {t.hud.chronicle}
        </button>
      </nav>
      <section className="hud-goal">
        {(arrived || closed) && (
          <p aria-live="polite">
            <b>{nameOf(near ?? goal)}</b>
            {closed && <span>{t.locked(FIRES_NEEDED - progress.fires.length)}</span>}
          </p>
        )}
        {!arrived && (
          <p>
            <span>
              {state.goal && (
                <span className="arrow" aria-hidden>
                  {ARROWS[state.goal.turn]}{' '}
                </span>
              )}
              <span aria-live="polite">{t.goals[goal]}</span>
            </span>
            {state.goal && <small>{t.hud.metres(state.goal.metres)}</small>}
          </p>
        )}
        <div className="hud-actions">
          {!arrived && (
            <button type="button" className="main" onClick={() => onTravel(goal)}>
              {t.hud.take}
            </button>
          )}
          {near && !closed && (
            <button type="button" className={arrived ? 'main' : ''} onClick={() => onEnter(near)}>
              {t.enter[near]}
              {!touch && <kbd>E</kbd>}
            </button>
          )}
        </div>
        {!arrived && <small className="hint">{touch ? t.hud.touch : t.hud.keys}</small>}
      </section>
    </div>
  );
}
