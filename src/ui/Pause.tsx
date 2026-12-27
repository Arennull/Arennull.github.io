import { useState } from 'react';
import { useI18n } from '../i18n';
import { useGame, useView } from './GameContext';
import { MenuButton } from './Menu';
import { Panel } from './Panel';
import { SettingsPanel } from './SettingsPanel';

export function Pause() {
  const game = useGame();
  const { t } = useI18n();
  const [settings, setSettings] = useState<'never' | 'open' | 'seen'>('never');
  if (settings === 'open') return <SettingsPanel onBack={() => setSettings('seen')} />;
  return (
    <Panel title={t.pause.title} onBack={() => game.resume()} className="pause">
      <nav>
        <MenuButton autoFocus={settings === 'never'} onClick={() => game.resume()}>
          {t.pause.resume}
        </MenuButton>
        <MenuButton autoFocus={settings === 'seen'} onClick={() => setSettings('open')}>
          {t.pause.settings}
        </MenuButton>
        <MenuButton sound="ui_back" onClick={() => game.toTitle()}>
          {t.pause.quit}
        </MenuButton>
      </nav>
    </Panel>
  );
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function Ending() {
  const game = useGame();
  const { story, played } = useView();
  const { t } = useI18n();
  return (
    <Panel title={t.end.title} onBack={() => game.stay()} className="ending">
      <p className="lead">{story.sentinel === 'named' ? t.end.named : t.end.broken}</p>
      <dl>
        <div>
          <dt>{t.end.time}</dt>
          <dd>{clock(played)}</dd>
        </div>
        <div>
          <dt>{t.end.stones}</dt>
          <dd>{story.rubbings.length} / 3</dd>
        </div>
      </dl>
      <nav>
        <MenuButton autoFocus onClick={() => game.stay()}>
          {t.end.stay}
        </MenuButton>
        <MenuButton sound="ui_back" onClick={() => game.toTitle()}>
          {t.end.menu}
        </MenuButton>
      </nav>
    </Panel>
  );
}
