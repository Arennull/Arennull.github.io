import { useEffect } from 'react';
import { GLYPHS } from '../../content/world';
import { actionOf } from '../app/settings';
import { NAME_ORDER } from '../game/story';
import { useI18n } from '../i18n';
import { NPCS, WORKSHOP } from '../world/level';
import { BRIDGE, GROVE, LOOKOUT, REACH, riverZ, ROADS, RUINS, VILLAGE } from '../world/terrain';
import { useGame, useView } from './GameContext';
import { MenuButton } from './Menu';
import { Panel } from './Panel';

const path = (points: readonly (readonly [number, number])[]) =>
  points.map(([x, z], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${z.toFixed(1)}`).join('');
const RIVER = path(
  Array.from({ length: 53 }, (_, i) => {
    const x = -REACH + i * 4;
    return [x, riverZ(x)] as const;
  }),
);

function ValleyMap() {
  const { at, story, objective } = useView();
  const { t } = useI18n();
  const { places } = t.journal;
  const goal = {
    find_mara: [NPCS.mara.x, NPCS.mara.z],
    see_edric: [WORKSHOP.x, WORKSHOP.z],
    learn_name: null,
    face_sentinel: RUINS,
    take_stone: RUINS,
    light_beacon: RUINS,
    return_to_mara: [NPCS.mara.x, NPCS.mara.z],
    explore: null,
  }[objective];
  const missing = (
    [
      ['bridge', BRIDGE],
      ['grove', GROVE],
      ['lookout', LOOKOUT],
    ] as const
  ).filter(([id]) => objective === 'learn_name' && !story.rubbings.includes(id));
  const label = (text: string, [x, z]: readonly [number, number], dy = -7) => (
    <text x={x} y={z + dy}>
      {text}
    </text>
  );
  return (
    <svg viewBox="-104 -104 208 208" role="img" aria-label={t.journal.map}>
      <path className="river" d={RIVER} />
      {ROADS.map((road, i) => (
        <path key={i} className="road" d={path(road)} />
      ))}
      <g className="hills">
        {[-84, -66, -48, 42, 60, 78].map((x, i) => (
          <path key={x} d={`M${x - 11} ${-78 + (i % 2) * 7}l11 -16l11 16`} />
        ))}
      </g>
      <g className="spots">
        {[
          [VILLAGE[0] - 8, VILLAGE[1]],
          [VILLAGE[0] + 13, VILLAGE[1] - 6],
          [VILLAGE[0] + 13, VILLAGE[1] + 9],
        ].map(([x, z]) => (
          <path key={`${x}`} d={`M${x} ${z}v-4l4 -4l4 4v4z`} />
        ))}
        <path d={`M${RUINS[0] - 3} ${RUINS[1]}v-9l3 -4l3 4v9z`} />
      </g>
      {label(places.village, [VILLAGE[0] - 30, VILLAGE[1] + 4], 0)}
      {label(places.bridge, [BRIDGE[0] - 17, BRIDGE[1]], -3)}
      {label(places.grove, GROVE, 11)}
      {label(places.lookout, LOOKOUT, 11)}
      {label(places.hill, [RUINS[0] + 21, RUINS[1]], 0)}
      {goal && <circle className="goal" cx={goal[0]} cy={goal[1]} r={5.5} />}
      {missing.map(([id, [x, z]]) => (
        <circle key={id} className="goal" cx={x} cy={z} r={5.5} />
      ))}
      {at && (
        <g transform={`translate(${at.x} ${at.z}) rotate(${(at.yaw * 180) / Math.PI})`}>
          <title>{t.journal.you}</title>
          <path className="me" d="M0 -6L4 5L0 2.5L-4 5Z" />
        </g>
      )}
    </svg>
  );
}

export function Journal() {
  const game = useGame();
  const { story, objective } = useView();
  const { t, lang } = useI18n();
  const j = t.journal;
  const close = () => game.toggleJournal(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const same = actionOf(game.settings.keys, e.code) === 'journal' && e.code !== 'Tab';
      if (!same || e.repeat) return;
      e.preventDefault();
      game.toggleJournal(false);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [game]);
  return (
    <Panel title={j.title} onBack={close} className="journal">
      <div className="columns">
        <div>
          <h3>{j.quest}</h3>
          <p className="lead">{t.objective[objective]}</p>
          <p>{t.hint[objective]}</p>
          <h3>{j.rubbings}</h3>
          <ul className="rubbings">
            {NAME_ORDER.map((id) =>
              story.rubbings.includes(id) ? (
                <li key={id}>
                  <b>{GLYPHS[id].glyph}</b>
                  <span>{GLYPHS[id].verse[lang]}</span>
                </li>
              ) : (
                <li key={id} className="blank">
                  <b aria-hidden="true">·</b>
                  <span>{j.noRubbing}</span>
                </li>
              ),
            )}
          </ul>
          <h3>{j.bag}</h3>
          <ul className="bag">
            {story.stone === 'carried' && (
              <li>
                <strong>{j.stone}</strong> {j.stoneText}
              </li>
            )}
            {story.bread > 0 && (
              <li>
                <strong>
                  {j.bread} × {story.bread}
                </strong>{' '}
                {j.breadText}
              </li>
            )}
            <li>{j.empty}</li>
          </ul>
        </div>
        <figure>
          <ValleyMap />
        </figure>
      </div>
      <MenuButton autoFocus sound="ui_back" onClick={close}>
        {j.close}
      </MenuButton>
    </Panel>
  );
}
