import { useEffect, useState } from 'react';
import {
  ACTIONS,
  canBind,
  DEFAULT_KEYS,
  keyName,
  MIXES,
  QUALITIES,
  rebind,
  type Action,
  type Settings,
} from '../app/settings';
import { useI18n } from '../i18n';
import { useGame, useSettings } from './GameContext';
import { MenuButton } from './Menu';
import { Panel } from './Panel';

const SIZES: readonly Settings['textSize'][] = [1, 1.2, 1.45];

export function SettingsPanel({ onBack }: { onBack: () => void }) {
  const game = useGame();
  const settings = useSettings();
  const { t } = useI18n();
  const s = t.settings;
  const [asking, setAsking] = useState<Action | null>(null);

  useEffect(() => {
    if (!asking) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (canBind(e.code)) game.change({ keys: rebind(game.settings.keys, asking, e.code) });
      setAsking(null);
    };
    addEventListener('keydown', onKey, { capture: true });
    return () => removeEventListener('keydown', onKey, { capture: true });
  }, [asking, game]);

  const flag = (key: 'muted' | 'invertY' | 'shake', label: string) => (
    <label className="flag">
      <input
        type="checkbox"
        checked={settings[key]}
        onChange={(e) => game.change({ [key]: e.target.checked })}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <Panel title={s.title} onBack={onBack} className="settings">
      <div className="columns">
        <div>
          <fieldset>
            <legend>{s.quality}</legend>
            <div className="options">
              {[null, ...QUALITIES].map((quality) => (
                <label key={quality ?? 'auto'} className="option">
                  <input
                    type="radio"
                    name="quality"
                    checked={settings.quality === quality}
                    onChange={() => game.change({ quality })}
                  />
                  <span>{quality ? s.qualities[quality] : s.auto}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{s.sound}</legend>
            {MIXES.map((mix) => (
              <label key={mix} className="slider">
                <span>{s.mixes[mix]}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(settings.volume[mix] * 100)}
                  onChange={(e) =>
                    game.change({
                      volume: { ...settings.volume, [mix]: Number(e.target.value) / 100 },
                    })
                  }
                />
              </label>
            ))}
            {flag('muted', s.muted)}
          </fieldset>
          <fieldset>
            <legend>{s.textSize}</legend>
            <div className="options">
              {SIZES.map((size) => (
                <label key={size} className="option">
                  <input
                    type="radio"
                    name="text"
                    checked={settings.textSize === size}
                    onChange={() => game.change({ textSize: size })}
                  />
                  <span style={{ fontSize: `${size}em` }}>Aa</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div>
          <fieldset>
            <legend>{s.comfort}</legend>
            <label className="slider">
              <span>{s.sensitivity}</span>
              <input
                type="range"
                min={30}
                max={250}
                step={10}
                value={Math.round(settings.sensitivity * 100)}
                onChange={(e) => game.change({ sensitivity: Number(e.target.value) / 100 })}
              />
            </label>
            {flag('invertY', s.invertY)}
            {flag('shake', s.shake)}
            <label className="flag">
              <input
                type="checkbox"
                checked={game.calm}
                onChange={(e) => game.change({ calm: e.target.checked })}
              />
              <span>{s.calm}</span>
            </label>
          </fieldset>
          <fieldset>
            <legend>{s.keys}</legend>
            <ul className="keys">
              {ACTIONS.map((action) => (
                <li key={action}>
                  <span id={`key-${action}`}>{s.actions[action]}</span>
                  <button
                    type="button"
                    aria-labelledby={`key-${action}`}
                    aria-describedby={`now-${action}`}
                    onClick={() => setAsking(action)}
                  >
                    <kbd id={`now-${action}`}>
                      {asking === action ? s.press : keyName(settings.keys[action])}
                    </kbd>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="small"
              onClick={() => game.change({ keys: DEFAULT_KEYS })}
            >
              {s.reset}
            </button>
            <p className="note">{s.mouse}</p>
          </fieldset>
        </div>
      </div>
      <MenuButton autoFocus sound="ui_back" onClick={onBack}>
        {s.back}
      </MenuButton>
    </Panel>
  );
}
