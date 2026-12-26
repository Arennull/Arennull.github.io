import { COLOR_INK, EMBLEM_ART, EMBLEM_SIZE, marked, type Color, type Emblem } from '../game/hero';

export const ink = (color: readonly number[]) =>
  `rgb(${color.map((v) => Math.round(v * 255)).join(' ')})`;

/** The emblem of the hero, from the same drawing that goes on the shield. Decorative. */
export function Crest({ emblem, color }: { emblem: Emblem; color: Color }) {
  const { cloth, mark } = COLOR_INK[color];
  const size = EMBLEM_SIZE + 2;
  return (
    <svg className="crest" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden>
      <rect width={size} height={size} fill={ink(cloth)} />
      {EMBLEM_ART[emblem].flatMap((line, row) =>
        [...line].map(
          (_, col) =>
            marked(emblem, col, row) && (
              <rect
                key={`${col}-${row}`}
                x={col + 1}
                y={row + 1}
                width={1}
                height={1}
                fill={ink(mark)}
              />
            ),
        ),
      )}
    </svg>
  );
}
