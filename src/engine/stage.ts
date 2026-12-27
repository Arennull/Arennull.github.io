import type { Quality } from '../app/settings';
import type { Session } from '../game/session';
import type { Boom } from '../world/boom';
import type { Valley } from '../world/valley';

/**
 * The only door between the game and whatever draws it. The game knows nothing of
 * meshes nor lights, and the stage changes nothing of the game.
 */
export interface Picture {
  /** Null behind the title: only the valley is seen. */
  game: Session | null;
  boom: Boom | null;
  /** How far the picture is between one step of the game and the next, from 0 to 1. */
  between: number;
  /** Seconds since the picture before, already limited. */
  dt: number;
  /** Seconds since it all began. */
  time: number;
  /** Less motion and no flashes. */
  calm: boolean;
  shake: boolean;
}

export interface StageStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export interface Stage {
  /** Loads everything the first region needs. `report` goes from 0 to 1. */
  load(report: (share: number) => void): Promise<void>;
  draw(picture: Picture): void;
  resize(width: number, height: number, ratio: number): void;
  quality(quality: Quality): void;
  /** Where the camera ended up, for the ears. */
  eye(): { x: number; y: number; z: number; yaw: number };
  stats(): StageStats;
  dispose(): void;
}
export type MakeStage = (canvas: HTMLCanvasElement, valley: Valley, onLost: () => void) => Stage;
