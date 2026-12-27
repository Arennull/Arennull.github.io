import { useEffect, useRef, useState } from 'react';
import { Game, type Trouble } from '../app/game';
import { DEFAULT_KEYS } from '../app/settings';
import { Audio } from '../engine/audio';
import { Input } from '../engine/input';
import { useSteadyHand } from '../hooks';
import { useI18n } from '../i18n';
import shapes from '../world/structures.json';
import { Valley } from '../world/valley';
import { GameContext, useView } from './GameContext';
import { Hud } from './Hud';
import { Journal } from './Journal';
import { useMenuKeys } from './menuKeys';
import { Ending, Pause } from './Pause';
import { Naming, Talk } from './Talk';
import { Title } from './Title';

declare global {
  interface Window {
    /** Only for the automatic tests, and only when they ask for it in the address. */
    __game?: Game;
  }
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function Trouble({ trouble }: { trouble: Trouble }) {
  const { t } = useI18n();
  return (
    <main className="trouble" role="alert">
      <h1>{t.error.title}</h1>
      <p>{t.error[trouble]}</p>
      <button type="button" className="menu-item" autoFocus onClick={() => location.reload()}>
        {t.error.retry}
      </button>
    </main>
  );
}

function Loading({ progress }: { progress: number }) {
  const { t } = useI18n();
  return (
    <main className="loading">
      <h1>Arennull</h1>
      <p role="status">{t.loading}</p>
      <progress max={1} value={progress} aria-label={t.loading} />
    </main>
  );
}

function Screens() {
  const { phase, trouble, progress, journal, text, naming, dark } = useView();
  if (phase === 'error' && trouble) return <Trouble trouble={trouble} />;
  if (phase === 'loading') return <Loading progress={progress} />;
  if (phase === 'title') return <Title />;
  return (
    <>
      <div className={`dark ${dark ? 'on' : ''}`} />
      {phase === 'playing' && !journal && <Hud />}
      {phase === 'playing' && text && <Talk />}
      {phase === 'playing' && naming && <Naming />}
      {phase === 'playing' && journal && <Journal />}
      {phase === 'paused' && <Pause />}
      {phase === 'ending' && <Ending />}
    </>
  );
}

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const steady = useSteadyHand();
  useMenuKeys();

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let made: Game | null = null;
    let left = false;
    let observer: ResizeObserver | null = null;
    void (async () => {
      try {
        const { makeStage } = await import('../stage');
        if (left) return;
        const valley = new Valley(shapes);
        const stage = makeStage(element, valley, () => made?.fail('lost'));
        const fit = () =>
          stage.resize(element.clientWidth, element.clientHeight, window.devicePixelRatio);
        observer = new ResizeObserver(fit);
        observer.observe(element);
        const audio = new Audio(`${import.meta.env.BASE_URL}assets/audio/`);
        made = new Game(stage, valley, new Input(element, DEFAULT_KEYS), audio, storage());
        if (new URLSearchParams(location.search).has('test')) window.__game = made;
        setGame(made);
        await made.start();
      } catch (error) {
        console.error(error);
        if (!left)
          setTrouble(error instanceof Error && error.name === 'NoWebGL' ? 'webgl' : 'load');
      }
    })();
    return () => {
      left = true;
      observer?.disconnect();
      made?.dispose();
    };
  }, []);

  return (
    <div className="game" {...steady}>
      <canvas ref={canvas} tabIndex={-1} aria-hidden="true" />
      {trouble ? (
        <Trouble trouble={trouble} />
      ) : game ? (
        <GameContext.Provider value={game}>
          <Screens />
        </GameContext.Provider>
      ) : (
        <Loading progress={0} />
      )}
    </div>
  );
}
