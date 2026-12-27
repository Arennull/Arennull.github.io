import { useState } from 'react';
import { useMediaQuery } from '../hooks';
import { useI18n } from '../i18n';
import { nextLang } from '../i18n/routes';
import { Credits } from './Credits';
import { useGame, useView } from './GameContext';
import { MenuButton } from './Menu';
import { SettingsPanel } from './SettingsPanel';

type Screen = 'menu' | 'sure' | 'settings' | 'credits';

export function Title() {
  const game = useGame();
  const { saved } = useView();
  const { t, lang, setLang } = useI18n();
  const [screen, setScreen] = useState<Screen>('menu');
  /** Where one comes back from, to leave the light on it. */
  const [from, setFrom] = useState<Screen>('menu');
  const open = (next: Screen) => {
    setScreen(next);
    setFrom(next);
  };
  const start = from === 'menu' || from === 'sure';
  const onlyTouch = useMediaQuery('(hover: none) and (pointer: coarse)');
  const back = () => setScreen('menu');

  if (screen === 'settings') return <SettingsPanel onBack={back} />;
  if (screen === 'credits') return <Credits onBack={back} />;
  return (
    <main className="title">
      <header>
        <h1>Arennull</h1>
        <p>{t.title.tagline}</p>
      </header>
      {screen === 'sure' ? (
        <nav
          key="sure"
          aria-label={t.title.sure}
          onKeyDown={(e) => {
            if (e.key === 'Escape') back();
          }}
        >
          <p className="ask">{t.title.sure}</p>
          <p className="note">{t.title.sureText}</p>
          <MenuButton autoFocus sound="ui_back" onClick={back}>
            {t.title.no}
          </MenuButton>
          <MenuButton onClick={() => game.newGame()}>{t.title.yes}</MenuButton>
        </nav>
      ) : (
        <nav key="menu" aria-label="Arennull">
          {saved === 'ok' && (
            <MenuButton autoFocus={start} onClick={() => game.continue()}>
              {t.title.continue}
            </MenuButton>
          )}
          <MenuButton
            autoFocus={start && saved !== 'ok'}
            onClick={() => (saved === 'ok' ? open('sure') : game.newGame())}
          >
            {t.title.fresh}
          </MenuButton>
          <MenuButton autoFocus={from === 'settings'} onClick={() => open('settings')}>
            {t.title.settings}
          </MenuButton>
          <MenuButton autoFocus={from === 'credits'} onClick={() => open('credits')}>
            {t.title.credits}
          </MenuButton>
          <MenuButton lang={nextLang(lang)} onClick={() => setLang(nextLang(lang))}>
            {t.title.language}
          </MenuButton>
          {(saved === 'damaged' || saved === 'newer') && (
            <p className="note" role="status">
              {t.title[saved]}
            </p>
          )}
          {onlyTouch && <p className="note">{t.title.touch}</p>}
        </nav>
      )}
    </main>
  );
}
