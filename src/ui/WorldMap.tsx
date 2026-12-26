import { useMemo, type CSSProperties } from 'react';
import { FIRES_NEEDED, PLACES, isTrial, type PlaceId } from '../game/places';
import { nextPlace, summitOpen, type Progress } from '../game/progress';
import { useMediaQuery } from '../hooks';
import { useI18n } from '../i18n';
import { drawMap, SPAN } from '../world/chart';
import { SITES } from '../world/terrain';
import { Dialog } from './Dialog';
import { usePlaceName } from './Hud';
import { useStage } from './stage';

/** Letters across and down. */
const WIDE = [72, 34] as const;
const NARROW = [40, 38] as const;
const percent = (v: number, [from, to]: readonly [number, number]) =>
  `${(((v - from) / (to - from)) * 100).toFixed(2)}%`;

/** The kingdom on parchment. Every place is a button. */
export function WorldMap({
  open,
  progress,
  onClose,
  onTravel,
}: {
  open: boolean;
  progress: Progress;
  onClose: () => void;
  onTravel: (id: PlaceId) => void;
}) {
  const { t } = useI18n();
  const { realm } = useStage();
  const nameOf = usePlaceName();
  const [cols, rows] = useMediaQuery('(max-width: 820px)') ? NARROW : WIDE;
  const chart = useMemo(() => drawMap(cols, rows), [cols, rows]);
  const goal = nextPlace(progress);
  const closed = !progress.won && !summitOpen(progress);
  const here = open ? realm?.position : undefined;
  return (
    <Dialog open={open} onClose={onClose} className="map" titleId="map-title">
      <header>
        <h2 id="map-title">{t.map.title}</h2>
        <button type="button" onClick={onClose}>
          {t.map.close}
        </button>
      </header>
      <p>
        {t.map.note} {closed && `${t.map.shut} ${t.locked(FIRES_NEEDED - progress.fires.length)}`}
      </p>
      <div className="chart">
        <pre aria-hidden style={{ '--cols': cols } as CSSProperties}>
          {chart}
        </pre>
        {here && (
          <span
            className="here"
            title={t.hud.here}
            style={{ left: percent(here.x, SPAN.x), top: percent(here.z, SPAN.z) }}
          >
            @
          </span>
        )}
        <ul>
          {PLACES.map((id) => {
            const [x, z] = SITES[id].at;
            const lit = isTrial(id) ? progress.fires.includes(id) : progress.won;
            return (
              <li key={id} style={{ left: percent(x, SPAN.x), top: percent(z, SPAN.z) }}>
                <button
                  type="button"
                  className={`${lit ? 'lit' : ''} ${id === goal ? 'goal' : ''}`}
                  // Without the picture there is nothing to see up there yet.
                  disabled={id === 'summit' && closed && !realm}
                  onClick={() => onTravel(id)}
                >
                  <span aria-hidden>{lit ? '*' : id === goal ? '!' : 'o'}</span>
                  {nameOf(id)}
                  {isTrial(id) && <span className="sr-only">, {lit ? t.map.lit : t.map.dark}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Dialog>
  );
}
