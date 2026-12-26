import { useEffect, useRef, useState } from 'react';
import { useLowPower, useMediaQuery, useReducedMotion } from './hooks';
import { useI18n } from './i18n';
import { realmStrings } from './i18n/realm';
import { LANG_LABEL, nextLang } from './i18n/routes';
import { CvDialog } from './ui/Panels';
import type { Mode, Realm, RealmState } from './world/Realm';

type Status = 'loading' | 'ready' | 'failed';

export default function App() {
  const { t, lang, setLang } = useI18n();
  const words = realmStrings[lang];
  const host = useRef<HTMLDivElement>(null);
  const realm = useRef<Realm | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [mode, setMode] = useState<Mode>('title');
  const [{ near, lit }, setState] = useState<RealmState>({ near: false, lit: false });
  const [cv, setCv] = useState(false);
  const reducedMotion = useReducedMotion();
  // Decided once: turning the phone must not start the journey again.
  const [lowPower] = useState(useLowPower());
  const touch = useMediaQuery('(pointer: coarse)');
  const name = t.hero.name;

  useEffect(() => {
    let gone = false;
    // The valley is heavy: the page shows its menu without waiting for it.
    import('./world/Realm')
      .then(({ Realm }) =>
        gone || !host.current
          ? null
          : Realm.create(host.current, { title: name, reducedMotion, lowPower, onState: setState }),
      )
      .then((made) => {
        if (gone) return made?.dispose();
        realm.current = made;
        setStatus('ready');
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setStatus('failed');
      });
    return () => {
      gone = true;
      realm.current?.dispose();
      realm.current = null;
      setStatus('loading');
      setMode('title');
      setState({ near: false, lit: false });
    };
  }, [name, reducedMotion, lowPower]);

  useEffect(() => realm.current?.setMode(mode), [mode]);

  // The button just pressed is gone: hand the focus to the new screen, not to the page.
  const screen = useRef<HTMLElement>(null);
  const shown = `${mode} ${lit}`;
  const seen = useRef(shown);
  useEffect(() => {
    if (seen.current === shown) return;
    seen.current = shown;
    screen.current?.focus({ preventScroll: true });
  }, [shown]);

  const say =
    mode === 'dragon' ? words.dragonLine : lit ? words.lit : near ? words.near : words.walk;

  return (
    <>
      <div className={`realm realm-${mode} realm-${status}`}>
        <div className="realm-view" ref={host} />

        {mode === 'title' ? (
          <main className="realm-title" ref={screen} tabIndex={-1}>
            <h1 className={status === 'ready' ? 'sr-only' : ''}>{name}</h1>
            <p className="realm-role">{t.hero.role}</p>
            <p className="realm-story" aria-live="polite">
              {status === 'loading'
                ? words.loading
                : status === 'failed'
                  ? words.failed
                  : words.story}
            </p>
            <nav className="realm-menu">
              {status === 'ready' && (
                <button type="button" onClick={() => setMode('walk')}>
                  {words.play}
                </button>
              )}
              <button type="button" onClick={() => setCv(true)}>
                {words.cv}
              </button>
              {status === 'ready' && (
                <button type="button" onClick={() => setMode('dragon')}>
                  {words.dragon}
                </button>
              )}
              <button type="button" onClick={() => setLang(nextLang(lang))}>
                {words.language}: {LANG_LABEL[lang]}
              </button>
            </nav>
          </main>
        ) : (
          <main className="realm-play" ref={screen} tabIndex={-1}>
            <button type="button" className="realm-back" onClick={() => setMode('title')}>
              {words.back}
            </button>
            <section className="realm-line">
              <p aria-live="polite">{say}</p>
              {mode === 'walk' && !lit && (
                <button
                  type="button"
                  onClick={() =>
                    near ? realm.current?.lightBeacon() : realm.current?.walkToBeacon()
                  }
                >
                  {near ? `${words.light}${touch ? '' : ' [E]'}` : words.take}
                </button>
              )}
              {mode === 'walk' && <small>{touch ? words.touch : words.keys}</small>}
            </section>
          </main>
        )}
      </div>
      <CvDialog open={cv} onClose={() => setCv(false)} />
    </>
  );
}
