import { Heightfield } from './heightfield';
import {
  growPlants,
  plantCircles,
  structureShapes,
  WORKSHOP_ROOM,
  zoneAt,
  type Plant,
  type Shapes,
} from './level';
import type { Air } from './boom';
import { Obstacles } from './obstacles';
import { bridgeDeck, onBridge, REACH } from './terrain';
import type { Footing } from './walker';

/** How near the edge of the walkable square anyone can get. */
const MARGIN = 5;

/** The valley as something to walk on: ground, bridge, walls and trunks. */
export class Valley implements Footing, Air {
  readonly field = new Heightfield();
  readonly plants: readonly Plant[] = growPlants();
  readonly obstacles: Obstacles;

  constructor(shapes: Shapes) {
    const ground = (x: number, z: number) => this.field.at(x, z);
    const built = structureShapes(shapes, ground);
    this.obstacles = new Obstacles(
      [...built.circles, ...plantCircles(this.plants, ground)],
      built.boxes,
    );
  }

  height(x: number, z: number): number {
    const ground = this.field.at(x, z);
    return onBridge(x, z) ? Math.max(ground, bridgeDeck(z)) : ground;
  }

  allowed(x: number, z: number): boolean {
    return Math.max(Math.abs(x), Math.abs(z)) < REACH - MARGIN;
  }

  ceiling(x: number, z: number): number {
    return zoneAt(x, z) === 'workshop' ? this.field.at(x, z) + WORKSHOP_ROOM.ceiling : Infinity;
  }
}
