import { describe, expect, it, vi } from 'vitest';
import { CellLayer } from '../engine/CellLayer';
import { drawFlame } from './flames';
import { View } from './View';

const COLS = 275;
const ROWS = 90;

/** Letters written for a fire `distance` metres in front of the camera. */
function lettersAt(distance: number): number {
  const layer = new CellLayer();
  layer.resize(COLS, ROWS);
  const view = new View();
  view.resize(COLS, ROWS, 16 / 9);
  view.aim(view.position.clone().set(0, 0, 0), view.position.clone().set(0, 0, -10), Infinity, 1);
  view.update();
  const put = vi.spyOn(layer, 'put');
  drawFlame(layer, view, [0, 0, -distance], 3.4, 1);
  return put.mock.calls.length;
}

describe('a flame', () => {
  it('burns at a distance', () => {
    expect(lettersAt(16)).toBeGreaterThan(50);
  });

  it('never costs more than one screen, however close the camera gets', () => {
    for (let distance = 0.6; distance < 20; distance += 0.2) {
      expect(lettersAt(distance)).toBeLessThanOrEqual(COLS * ROWS);
    }
    expect(lettersAt(2)).toBe(0);
  });
});
