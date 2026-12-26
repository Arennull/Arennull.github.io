import type { ReactNode } from 'react';
import { CHAPTERS } from '../../../content/story';
import type { TrialId } from '../../game/places';
import { useI18n } from '../../i18n';
import { Panel } from '../stage';

export interface TrialProps {
  onDone: () => void;
  onLeave: () => void;
}

/** The frame all trials share: where we are, what it is about and the way out. */
export function Trial({
  id,
  onLeave,
  children,
}: {
  id: TrialId;
  onLeave: () => void;
  children: ReactNode;
}) {
  const { t, lang } = useI18n();
  const { place, skill } = CHAPTERS[id];
  return (
    <Panel className={`trial trial-${id}`} label={place[lang]}>
      <header>
        <h2>
          {place[lang]}
          <small>{skill[lang]}</small>
        </h2>
        <button type="button" onClick={onLeave}>
          {t.talk.leave}
        </button>
      </header>
      {children}
    </Panel>
  );
}
