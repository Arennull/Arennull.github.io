import { useI18n } from '../i18n';
import { MenuButton } from './Menu';
import { Panel } from './Panel';

const ENGINE = 'Three.js (MIT)';

export function Credits({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const { credits } = t;
  return (
    <Panel title={credits.title} onBack={onBack}>
      <div className="credits">
        <p className="lead">{credits.made}</p>
        <p>{credits.models}</p>
        <p>{credits.sound}</p>
        <p>{credits.music}</p>
        <p>
          {credits.engine}: {ENGINE} · React (MIT)
        </p>
        <p>{credits.fonts}</p>
        <p>
          <a href={`${import.meta.env.BASE_URL}licenses.txt`} target="_blank" rel="noreferrer">
            {credits.licences}
          </a>
        </p>
      </div>
      <MenuButton autoFocus sound="ui_back" onClick={onBack}>
        {credits.back}
      </MenuButton>
    </Panel>
  );
}
