import { useEffect, useState } from 'react';
import { healthShare, type View } from '../app/game';
import { keyName } from '../app/settings';
import { useI18n } from '../i18n';
import { useSettings, useView } from './GameContext';

function Meter({ value, label, kind }: { value: number; label: string; kind: string }) {
  return (
    <div
      className={`meter ${kind}`}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <i style={{ transform: `scaleX(${value})` }} />
    </div>
  );
}

/** Shows something for a while. */
function useAWhile<T>(value: T, seconds: number): boolean {
  const [gone, setGone] = useState<T | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setGone(value), seconds * 1000);
    return () => clearTimeout(id);
  }, [value, seconds]);
  return gone !== value;
}

function Notice({ notice }: { notice: NonNullable<View['notice']> }) {
  const { t, lang } = useI18n();
  const shown = useAWhile(notice.id, notice.kind === 'place' ? 4.2 : 3.4);
  const text = 'text' in notice ? notice.text[lang] : t.hud[notice.kind];
  return (
    <p
      key={notice.id}
      className={`notice ${notice.kind === 'place' ? 'place' : ''} ${shown ? '' : 'gone'}`}
      role="status"
    >
      {text}
    </p>
  );
}

function Objective({ objective }: { objective: View['objective'] }) {
  const { t } = useI18n();
  const fresh = useAWhile(objective, 9);
  return (
    <div className={`objective ${fresh ? 'fresh' : ''}`} role="status">
      <strong>{t.objective[objective]}</strong>
      <span>{t.hint[objective]}</span>
    </div>
  );
}

export function Hud() {
  const { offer, duel, story, notice, objective, scene } = useView();
  const { t } = useI18n();
  const { keys } = useSettings();
  const who = offer?.kind === 'talk' ? ` ${t.names[offer.id]}` : '';
  const hurt = story.health < 100;
  return (
    <div className="hud">
      {scene !== 'ritual' && !duel && <Objective objective={objective} />}
      {notice && <Notice key={notice.id} notice={notice} />}
      {offer && (
        <p className="offer" role="status">
          <kbd>{keyName(keys.interact)}</kbd>
          {t.act[offer.kind]}
          {who}
        </p>
      )}
      {duel && (
        <div className="versus">
          <span>{t.names.sentinel}</span>
          <Meter kind="foe" value={duel.foe} label={t.names.sentinel} />
          <p>
            <kbd>{keyName(keys.attack)}</kbd> <kbd>{keyName(keys.block)}</kbd>{' '}
            <kbd>{keyName(keys.dodge)}</kbd> {t.hud.fight}
          </p>
        </div>
      )}
      {(hurt || duel) && (
        <div className="body">
          <Meter kind="health" value={healthShare(story)} label={t.hud.health} />
          {duel && <Meter kind="stamina" value={duel.stamina} label={t.hud.stamina} />}
          {story.bread > 0 && hurt && (
            <p>
              <kbd>{keyName(keys.eat)}</kbd> {t.hud.bread} × {story.bread}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
