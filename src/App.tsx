import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHAPTERS, TITLE_CAPITALS } from '../content/story';
import { defaultHero, levelOf, type Hero } from './game/hero';
import { isTrial, type PlaceId, type TrialId } from './game/places';
import { hopeOf, summitOpen } from './game/progress';
import { useLowPower, useMediaQuery, useReducedMotion, useSteadyHand } from './hooks';
import { Boss } from './ui/Boss';
import { Chronicle } from './ui/Chronicle';
import { HeroMaker } from './ui/HeroMaker';
import { Hud } from './ui/Hud';
import { setMusic } from './ui/sfx';
import { StageContext, useScene } from './ui/stage';
import { Awakening, Credits, Dawn, Epilogue, Found, Prologue, Village } from './ui/Tale';
import { Talk } from './ui/Talk';
import { TitleScreen, type Status } from './ui/TitleScreen';
import { Archive, Ask } from './ui/trials/Archive';
import { Forest } from './ui/trials/Forest';
import { Forge } from './ui/trials/Forge';
import { Golems } from './ui/trials/Golems';
import { Tower } from './ui/trials/Tower';
import type { TrialProps } from './ui/trials/Trial';
import { useProgress } from './ui/useProgress';
import { WorldMap } from './ui/WorldMap';
import { drawMap } from './world/chart';
import type { Realm, RealmState } from './world/Realm';

type Screen =
  | { kind: 'title' | 'hero' | 'prologue' | 'awakening' | 'walk' }
  | { kind: 'place'; id: PlaceId }
  /** `risen` is whether its fire was dark until now. */
  | { kind: 'found'; id: TrialId; risen: boolean }
  | { kind: 'boss' | 'dawn' | 'epilogue' | 'credits' };

const TRIAL_VIEWS: Record<TrialId, (props: TrialProps) => React.JSX.Element> = {
  forest: Forest,
  archive: Archive,
  tower: Tower,
  golems: Golems,
  forge: Forge,
};

/** A trial from its first words to its last. */
function TrialVisit({ id, onDone, onLeave }: TrialProps & { id: TrialId }) {
  const [ready, setReady] = useState(false);
  useScene({ kind: 'place', id });
  const View = TRIAL_VIEWS[id];
  return ready ? (
    <View onDone={onDone} onLeave={onLeave} />
  ) : (
    <Talk lines={CHAPTERS[id].intro} onDone={() => setReady(true)} />
  );
}

/** Once lit, the Archive stays open for questions. */
function ArchiveVisit({ onLeave }: { onLeave: () => void }) {
  useScene({ kind: 'place', id: 'archive' });
  return <Ask onLeave={onLeave} />;
}

/** The stones are read in the chronicle, with the hall behind. */
function HallVisit() {
  useScene({ kind: 'place', id: 'hall' });
  return null;
}

/** Where the valley cannot be drawn, its map stands behind the tale. */
function Backdrop() {
  const chart = useMemo(() => drawMap(200, 64), []);
  return (
    <pre className="backdrop" aria-hidden>
      {chart}
    </pre>
  );
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [realm, setRealm] = useState<Realm | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [screen, setScreen] = useState<Screen>({ kind: 'title' });
  const [state, setState] = useState<RealmState>({ near: null, goal: null });
  const [mapOpen, setMapOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [progress, send] = useProgress();
  const reducedMotion = useReducedMotion();
  const steady = useSteadyHand();
  // Decided once: turning the phone must not start the journey again.
  const [lowPower] = useState(useLowPower());
  const touch = useMediaQuery('(pointer: coarse)');

  useEffect(() => {
    let gone = false;
    let made: Realm | null = null;
    // The valley is heavy: the page shows its menu without waiting for it.
    import('./world/Realm')
      .then(({ Realm }) =>
        gone || !host.current
          ? null
          : Realm.create(host.current, {
              title: TITLE_CAPITALS,
              reducedMotion,
              lowPower,
              onState: setState,
            }),
      )
      .then((realm) => {
        if (gone) return realm?.dispose();
        made = realm;
        setRealm(realm);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setStatus('failed');
      });
    return () => {
      gone = true;
      made?.dispose();
      setRealm(null);
      setStatus('loading');
      setState({ near: null, goal: null });
    };
  }, [reducedMotion, lowPower]);

  useEffect(
    () => realm?.setProgress(progress.fires, progress.won, hopeOf(progress)),
    [realm, progress],
  );

  const hero = useMemo(() => progress.hero ?? defaultHero('?'), [progress.hero]);
  const level = levelOf(progress);
  const { kind } = screen;
  const choosing = kind === 'hero';
  // While choosing, it wears what is being tried on.
  useEffect(() => {
    if (!choosing) realm?.dress(hero, level);
  }, [realm, hero, level, choosing]);
  const tryOn = useCallback((hero: Hero) => realm?.dress(hero, level), [realm, level]);

  useEffect(() => {
    if (kind !== 'boss' && kind !== 'dawn') setMusic(kind === 'credits' ? 'dawn' : 'valley');
  }, [kind]);

  const go = (kind: Exclude<Screen['kind'], 'place' | 'found'>) => setScreen({ kind });
  const walk = useCallback(() => setScreen({ kind: 'walk' }), []);
  const showMap = useCallback(() => setMapOpen(true), []);
  const enter = useCallback(
    (id: PlaceId) => {
      if (id === 'summit') {
        if (progress.won) setScreen({ kind: 'epilogue' });
        else if (summitOpen(progress)) setScreen({ kind: 'boss' });
        return;
      }
      if (id === 'hall') setProjectsOpen(true);
      setScreen({ kind: 'place', id });
    },
    [progress],
  );
  const travel = (id: PlaceId) => {
    setMapOpen(false);
    if (realm) realm.travel(id, () => {});
    else enter(id);
  };
  const closeProjects = useCallback(() => {
    setProjectsOpen(false);
    setScreen((now) => (now.kind === 'place' && now.id === 'hall' ? { kind: 'walk' } : now));
  }, []);

  const stage = useMemo(
    () => ({ realm, reducedMotion, touch, hero }),
    [realm, reducedMotion, touch, hero],
  );

  return (
    <StageContext.Provider value={stage}>
      <div className={`realm realm-${kind}`} {...steady}>
        <div className="realm-view" ref={host} />
        {status === 'failed' && <Backdrop />}
        {kind === 'title' && (
          <TitleScreen
            status={status}
            progress={progress}
            onPlay={() => go(progress.awake && progress.hero ? 'walk' : 'hero')}
            onRestart={() => {
              send({ type: 'reset' });
              go('hero');
            }}
            onProjects={() => setProjectsOpen(true)}
          />
        )}
        {kind === 'hero' && (
          <HeroMaker
            start={progress.hero}
            again={progress.awake}
            onDress={tryOn}
            onDone={(made) => {
              send({ type: 'dress', hero: made });
              go(progress.awake ? 'walk' : 'prologue');
            }}
            onLeave={() => go(progress.awake && progress.hero ? 'walk' : 'title')}
          />
        )}
        {kind === 'prologue' && <Prologue onDone={() => go('awakening')} />}
        {kind === 'awakening' && (
          <Awakening
            onDone={() => {
              send({ type: 'wake' });
              walk();
            }}
          />
        )}
        {kind === 'walk' && (
          <Hud
            progress={progress}
            state={state}
            busy={mapOpen || projectsOpen}
            onEnter={enter}
            onTravel={travel}
            onMap={showMap}
            onProjects={() => setProjectsOpen(true)}
            onTitle={() => go('title')}
            onHero={() => go('hero')}
          />
        )}
        {screen.kind === 'place' &&
          (screen.id === 'village' ? (
            <Village
              told={progress.told}
              onDone={() => {
                send({ type: 'tell' });
                walk();
              }}
            />
          ) : screen.id === 'archive' && progress.fires.includes('archive') ? (
            <ArchiveVisit onLeave={walk} />
          ) : isTrial(screen.id) ? (
            <TrialVisit
              key={screen.id}
              id={screen.id}
              onLeave={walk}
              onDone={() => {
                const id = screen.id as TrialId;
                send({ type: 'light', id });
                setScreen({ kind: 'found', id, risen: !progress.fires.includes(id) });
              }}
            />
          ) : (
            <HallVisit />
          ))}
        {screen.kind === 'found' && (
          <Found
            id={screen.id}
            level={screen.risen ? level : null}
            onDone={walk}
            onProjects={() => setProjectsOpen(true)}
          />
        )}
        {kind === 'boss' && (
          <Boss
            progress={progress}
            onLeave={walk}
            onDone={() => {
              send({ type: 'win' });
              go('dawn');
            }}
          />
        )}
        {kind === 'dawn' && <Dawn onDone={() => go('epilogue')} />}
        {kind === 'epilogue' && <Epilogue onDone={() => go('credits')} />}
        {kind === 'credits' && <Credits onProjects={() => setProjectsOpen(true)} onStay={walk} />}
      </div>
      <WorldMap
        open={mapOpen}
        progress={progress}
        onClose={() => setMapOpen(false)}
        onTravel={travel}
      />
      <Chronicle open={projectsOpen} onClose={closeProjects} />
    </StageContext.Provider>
  );
}
