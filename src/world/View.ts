import * as THREE from 'three';
import { FAR } from './surface';

export interface Projection {
  /** Position on the grid of letters, not rounded. */
  col: number;
  row: number;
  /** Distance to the camera, 0–1 of what it sees. */
  depth: number;
  /** Cells that one metre takes at that distance. */
  colsPerMetre: number;
  rowsPerMetre: number;
}

const FIELD_OF_VIEW = 46;

/** The camera, and where things of the world fall on the grid. */
export class View {
  readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, FAR * 1.5);
  readonly position = new THREE.Vector3();
  readonly target = new THREE.Vector3();
  cols = 1;
  rows = 1;
  /** How far the middle of the picture moves left and up, as a share of its size. */
  private readonly lean = { x: 0, y: 0 };
  private aspect = 1;
  private readonly point = new THREE.Vector3();

  resize(cols: number, rows: number, aspect: number) {
    this.cols = cols;
    this.rows = rows;
    this.aspect = aspect;
    // On a phone held upright the same angle would show a sliver of the valley.
    this.camera.fov = aspect < 1 ? FIELD_OF_VIEW + 16 : FIELD_OF_VIEW;
    this.shift(this.lean.x, this.lean.y);
  }

  /** Makes room for what the page puts over the picture. */
  shift(x: number, y: number) {
    this.lean.x = x;
    this.lean.y = y;
    // It also sets the aspect of the camera, from the full size.
    this.camera.setViewOffset(this.aspect, 1, x * this.aspect, y, this.aspect, 1);
  }

  /** Glides towards a shot; `pull` is how fast, in e-folds per second. */
  aim(position: THREE.Vector3, target: THREE.Vector3, pull: number, dt: number) {
    const t = pull === Infinity ? 1 : 1 - Math.exp(-pull * dt);
    this.position.lerp(position, t);
    this.target.lerp(target, t);
  }

  update() {
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  /** Null when the point is behind the camera. */
  project(x: number, y: number, z: number): Projection | null {
    const distance = this.point.set(x, y, z).distanceTo(this.camera.position);
    this.point.applyMatrix4(this.camera.matrixWorldInverse);
    const ahead = -this.point.z;
    if (ahead < 0.5) return null;
    this.point.applyMatrix4(this.camera.projectionMatrix);
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * ahead;
    return {
      col: ((this.point.x + 1) / 2) * this.cols,
      row: ((1 - this.point.y) / 2) * this.rows,
      depth: distance / FAR,
      colsPerMetre: this.cols / (2 * half * this.aspect),
      rowsPerMetre: this.rows / (2 * half),
    };
  }

  /** Follows the line of sight through a point of the screen (0–1) until it meets the ground. */
  pick(
    u: number,
    v: number,
    height: (x: number, z: number) => number,
  ): { x: number; z: number } | null {
    const direction = this.point.set(u * 2 - 1, 1 - v * 2, 0.5).unproject(this.camera);
    direction.sub(this.camera.position).normalize();
    for (let far = 1; far < 260; far += 0.5) {
      const x = this.camera.position.x + direction.x * far;
      const z = this.camera.position.z + direction.z * far;
      if (this.camera.position.y + direction.y * far <= height(x, z)) return { x, z };
    }
    return null;
  }
}
