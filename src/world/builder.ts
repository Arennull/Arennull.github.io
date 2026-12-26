import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Rgb } from '../engine/CellLayer';
import { materialId, type Material } from '../engine/materials';

export const STONE: Rgb = [0.6, 0.6, 0.62];
export const DARK_STONE: Rgb = [0.4, 0.4, 0.46];
export const WOOD: Rgb = [0.5, 0.33, 0.2];
export const PLASTER: Rgb = [0.78, 0.7, 0.55];
export const ROOF: Rgb = [0.72, 0.36, 0.2];
export const PINE: Rgb = [0.16, 0.4, 0.22];
export const TRUNK: Rgb = [0.34, 0.23, 0.15];
export const WINDOW: Rgb = [1, 0.75, 0.3];

/** Collects simple solids, painted, into one mesh. */
export class Builder {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, color: Rgb, material: Material, place: THREE.Matrix4) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    part.deleteAttribute('uv');
    part.deleteAttribute('normal');
    part.applyMatrix4(place);
    const count = part.getAttribute('position').count;
    const tint = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.set(color, i * 3);
    part.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    part.setAttribute(
      'kind',
      new THREE.BufferAttribute(new Float32Array(count).fill(materialId(material)), 1),
    );
    this.parts.push(part);
    return this;
  }

  build(): THREE.BufferGeometry {
    return mergeGeometries(this.parts);
  }
}

export const at = (x: number, y: number, z: number, turn = 0) =>
  new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);

export function tower(into: Builder, x: number, y: number, z: number, size: number) {
  const place = at(x, y, z);
  const drum = (top: number, bottom: number, height: number, from: number) =>
    new THREE.CylinderGeometry(top * size, bottom * size, height * size, 9).translate(
      0,
      (from + height / 2) * size,
      0,
    );
  into.add(drum(1.5, 2.2, 6, -1), STONE, 'stone', place);
  into.add(drum(2.1, 1.6, 0.8, 5), DARK_STONE, 'stone', place);
  into.add(drum(1.5, 0.7, 0.9, 5.8), WOOD, 'wood', place);
}

/** Height of the bowl of a beacon over its foot, for a tower of size one. */
export const BOWL = 6.8;
