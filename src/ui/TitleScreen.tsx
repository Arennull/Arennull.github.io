import { useEffect, useRef, useState } from 'react';
import { TITLE } from '../../content/story';
import type { Progress } from '../game/progress';
import { useI18n } from '../i18n';
import { LANG_LABEL, nextLang } from '../i18n/routes';
import { useSound } from './sfx';
import { useScene } from './stage';

export type Status = 'loading' | 'ready' | 'failed';

export function TitleScreen({
  status,
  progress,
  onPlay,
  onRestart,
  onProjects,
}: {
  status: Status;
  progress: Progress;
  onPlay: () => void;
  onRestart: () => void;
  onProjects: () => void;
}) {
  const { t, lang, setLang } = useI18n();
  const [sound, setSound] = useSound();
  const [sure, setSure] = useState(false);
  const main = useRef<HTMLElement>(null);
  useScene({ kind: 'title' });
  useEffect(() => main.current?.focus({ preventScroll: true }), []);
  return (
    <main className="title-screen" ref={main} tabIndex={-1}>
      <h1 className={status === 'ready' ? 'sr-only' : ''}>{TITLE}</h1>
      <p className="tagline">{t.title.tagline}</p>
      <nav>
        {status !== 'loading' && (
          <button type="button" onClick={onPlay}>
            {progress.awake ? t.title.resume : t.title.play}
          </button>
        )}
        {progress.awake && status !== 'loading' && (
          <button
            key={sure ? 'sure' : 'again'}
            type="button"
            autoFocus={sure}
            onClick={() => (sure ? onRestart() : setSure(true))}
          >
            {sure ? t.title.sure : t.title.again}
          </button>
        )}
        <button type="button" onClick={onProjects}>
          {t.title.chronicle}
        </button>
        <div className="settings">
          <button type="button" onClick={() => setLang(nextLang(lang))}>
            {t.title.language}: {LANG_LABEL[lang]}
          </button>
          <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)}>
            {t.title.sound}: {sound ? t.title.on : t.title.off}
          </button>
        </div>
      </nav>
      <p className="credit" aria-live="polite">
        {status === 'loading'
          ? t.title.loading
          : status === 'failed'
            ? t.title.flat
            : t.title.credit}
      </p>
    </main>
  );
}
