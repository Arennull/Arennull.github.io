import * as THREE from 'three';
import { projects } from '../../content/projects';
import type { Rgb } from '../engine/CellLayer';
import type { Material } from '../engine/materials';
import { TRIALS, type TrialId } from '../game/places';
import { seeded } from '../lib/random';
import {
  BOWL,
  Builder,
  DARK_STONE,
  PINE,
  PLASTER,
  ROOF,
  STONE,
  TRUNK,
  WINDOW,
  WOOD,
  at,
  tower,
} from './builder';
import { SITES, ground } from './terrain';

type Shape = THREE.BufferGeometry;
const PALE: Rgb = [0.78, 0.76, 0.7];
const VOID: Rgb = [0.05, 0.05, 0.08];
const IRON: Rgb = [0.34, 0.36, 0.42];
const BRASS: Rgb = [0.9, 0.68, 0.3];

const BRAZIER_SIZE = 0.6;
/** Where each guardian keeps its fire: beside the way in, never in front of it. */
const BRAZIER_AT: Record<TrialId, readonly [number, number]> = {
  forest: [-55, -20],
  archive: [-41, -87],
  tower: [56, 50],
  golems: [73, -82],
  forge: [-51, 98],
};
/** The point where each fire burns. */
export const BRAZIERS = Object.fromEntries(
  TRIALS.map((id) => {
    const [x, z] = BRAZIER_AT[id];
    return [id, [x, ground(x, z) + BOWL * BRAZIER_SIZE, z] as const];
  }),
) as Record<TrialId, readonly [number, number, number]>;

/** Pieces placed around the foot of a landmark, which faces where the traveller stops. */
function around(into: Builder, id: keyof typeof SITES) {
  const { at: foot, stop } = SITES[id];
  const turn = Math.atan2(stop[0] - foot[0], stop[1] - foot[1]);
  const place = at(foot[0], ground(...foot), foot[1], turn);
  const add = (shape: Shape, color: Rgb, material: Material) =>
    into.add(shape, color, material, place);
  return {
    box: (
      [w, h, d]: [number, number, number],
      [x, y, z]: [number, number, number],
      color: Rgb,
      material: Material = 'stone',
    ) => add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color, material),
    drum: (
      [top, bottom, h]: [number, number, number],
      [x, y, z]: [number, number, number],
      color: Rgb,
      material: Material = 'stone',
      sides = 9,
    ) =>
      add(
        new THREE.CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z),
        color,
        material,
      ),
    add,
  };
}

function greatTree(into: Builder) {
  const { drum, box, add } = around(into, 'forest');
  drum([1.3, 2.6, 13], [0, -1, 0], TRUNK, 'wood', 8);
  const random = seeded(5);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * 5.2, Math.sin(angle) * 5.2];
    const y = 11 + random() * 4;
    add(new THREE.IcosahedronGeometry(3 + random() * 1.4, 0).translate(x, y, z), PINE, 'forest');
    // Fruits that are not quite fruits.
    box([0.35, 0.5, 0.35], [x * 1.1, y - 4.6, z * 1.1], WINDOW, 'fire');
    drum([0.05, 0.05, 1.6], [x * 1.1, y - 4.2, z * 1.1], TRUNK, 'wood', 4);
  }
  add(new THREE.IcosahedronGeometry(5.4, 1).translate(0, 16.5, 0), PINE, 'forest');
  for (let i = 0; i < 5; i++) {
    const angle = i * 1.26 + 0.3;
    add(
      new THREE.ConeGeometry(0.8, 5, 5)
        .rotateX(1.25)
        .rotateY(angle)
        .translate(Math.sin(angle) * 2.8, 0.4, Math.cos(angle) * 2.8),
      TRUNK,
      'wood',
    );
  }
}

function archiveGate(into: Builder) {
  const { box, drum, add } = around(into, 'archive');
  box([26, 15, 8], [0, -1, -5], DARK_STONE);
  for (let i = 0; i < 4; i++) box([20 - i * 2, 0.5, 5 - i], [0, i * 0.45, 2.4 - i * 0.4], PALE);
  box([5.4, 8, 0.6], [0, 1.4, -0.9], VOID);
  box([6.8, 0.9, 1], [0, 9.2, -0.7], BRASS);
  for (const x of [-9, -5.4, 5.4, 9]) {
    drum([0.85, 1, 10.4], [x, 1.2, 0.2], PALE, 'stone', 8);
    box([2.6, 0.8, 2.6], [x, 11.4, 0.2], PALE);
  }
  box([22, 1.6, 3.4], [0, 12.1, 0], STONE);
  add(
    new THREE.CylinderGeometry(12.4, 12.4, 3, 3)
      .rotateX(-Math.PI / 2)
      .scale(1, 0.42, 1)
      .translate(0, 16, 0),
    STONE,
    'stone',
  );
  for (const x of [-7.2, 7.2]) box([1, 2.4, 0.3], [x, 5, -0.8], WINDOW, 'fire');
}

/** Height of the pivot of the scales over the foot of the tower. */
const PIVOT = 17.5;

function scaleTower(into: Builder) {
  const { box, drum } = around(into, 'tower');
  drum([2.4, 3.6, 13], [0, -1, 0], STONE, 'stone', 8);
  drum([3.2, 2.6, 1.2], [0, 12, 0], DARK_STONE, 'stone', 8);
  drum([0.5, 0.7, 5], [0, 13, 0], BRASS, 'stone', 6);
  box([1.7, 3, 0.4], [0, 0, 3.2], WOOD, 'wood');
  for (const y of [5, 8.6]) box([0.8, 1.3, 0.3], [0, y, 2.9], WINDOW, 'fire');
}

/** The beam and its two pans, apart from the rest because they move. */
export function scaleBeam(material: THREE.Material): THREE.Mesh {
  // Brighter than any brass, or it is lost against the mountain.
  const polished: Rgb = [1.7, 1.25, 0.5];
  const { at: foot, stop } = SITES.tower;
  const into = new Builder();
  const none = new THREE.Matrix4();
  into.add(new THREE.BoxGeometry(17, 0.7, 0.7), polished, 'stone', none);
  into.add(new THREE.OctahedronGeometry(1.1), polished, 'stone', none);
  for (const x of [-8, 8]) {
    for (const dx of [-1.7, 1.7]) {
      into.add(
        new THREE.CylinderGeometry(0.09, 0.09, 6.2, 4)
          .rotateZ(Math.atan2(dx, 6))
          .translate(x + dx / 2, -3, 0),
        polished,
        'stone',
        none,
      );
    }
    into.add(
      new THREE.CylinderGeometry(2.3, 1.3, 0.8, 10).translate(x, -6.3, 0),
      polished,
      'stone',
      none,
    );
  }
  const mesh = new THREE.Mesh(into.build(), material);
  mesh.position.set(foot[0], ground(...foot) + PIVOT, foot[1]);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.y = Math.atan2(stop[0] - foot[0], stop[1] - foot[1]);
  return mesh;
}

/** Seven, apart from the rest because it can stand up. */
export function giant(material: THREE.Material): THREE.Mesh {
  const into = new Builder();
  const { box } = around(into, 'golems');
  for (const x of [-1.9, 1.9]) {
    box([2.4, 5, 2.8], [x, -0.3, 0], DARK_STONE);
    box([2.9, 1, 3.6], [x, -0.3, 0.4], STONE);
  }
  box([7.4, 5.6, 4], [0, 4.6, 0], STONE);
  box([4.4, 2.2, 0.5], [0, 6.2, 2], DARK_STONE);
  box([0.9, 0.9, 0.3], [0, 7, 2.3], WINDOW, 'fire');
  box([9.6, 2, 3.4], [0, 9.6, 0], DARK_STONE);
  for (const x of [-5.4, 5.4]) {
    box([2.4, 7.4, 2.6], [x, 2.6, 0.3], STONE);
    box([2.9, 2, 3.1], [x, 1.2, 0.5], DARK_STONE);
  }
  box([3.8, 3.2, 3.4], [0, 11.6, 0.2], STONE);
  box([4.4, 0.8, 3.8], [0, 13.6, 0.3], DARK_STONE);
  for (const x of [-0.95, 0.95]) box([0.8, 0.6, 0.3], [x, 12.7, 1.9], WINDOW, 'fire');
  return new THREE.Mesh(into.build(), material);
}

/** What is left of the citadel. */
function ruins(into: Builder) {
  const { box } = around(into, 'golems');
  for (const [x, h, z] of [
    [-13, 9, -5],
    [-9.4, 5, -7],
    [10, 6, -7],
    [13.4, 10, -5],
  ] as const) {
    box([3.6, h, 3.4], [x, -1, z], DARK_STONE);
    for (const dx of [-1.2, 1.2]) box([0.9, 1, 3.4], [x + dx, h - 1, z], DARK_STONE);
  }
}

/** Where the hammer falls. */
export const ANVIL = (() => {
  const [x, z] = [SITES.forge.at[0] + 0.4, SITES.forge.at[1] - 5.6];
  return [x, ground(x, z) + 1.7, z] as const;
})();
/** Where the smoke of the forge comes out. */
export const CHIMNEY = (() => {
  const [x, z] = SITES.forge.at;
  return [x - 3, ground(x, z) + 13, z + 1] as const;
})();

function forge(into: Builder) {
  const { box, add } = around(into, 'forge');
  box([10, 5, 6], [0, -0.4, -1], DARK_STONE);
  add(
    new THREE.ConeGeometry(7.6, 4, 4)
      .rotateY(Math.PI / 4)
      .scale(1.05, 1, 0.7)
      .translate(0, 6.6, -1),
    ROOF,
    'roof',
  );
  box([2, 13, 2], [3, 0, -1], STONE);
  box([4, 3.2, 0.4], [-0.6, 0, 2], WINDOW, 'fire');
  box([5, 0.6, 0.8], [-0.6, 3.2, 2.1], WOOD, 'wood');
  // The anvil, in the open.
  box([0.9, 1, 0.8], [-0.4, 0, 5.6], IRON);
  box([2, 0.5, 0.9], [-0.4, 1, 5.6], IRON);
  box([1.6, 1.1, 1.2], [3.2, 0, 4.6], PLASTER, 'wood');
}

/** One standing stone for each project; the two biggest pieces of work stand taller. */
function hall(into: Builder) {
  const { box } = around(into, 'hall');
  projects.forEach((project, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const step = Math.floor(i / 2);
    if (project.featured) {
      box([3, 9.5, 1.1], [side * 2.6, -0.4, -4], PALE);
      box([2, 0.5, 0.3], [side * 2.6, 6.6, -3.4], WINDOW, 'fire');
      return;
    }
    const angle = 0.5 + step * 0.36;
    box(
      [1.9, 4.6 - step * 0.3, 0.9],
      [side * Math.sin(angle) * 10, -0.4, -Math.cos(angle) * 8 + 4],
      STONE,
    );
  });
  box([11, 0.5, 4], [0, -0.2, -3.6], DARK_STONE);
}

/** Everything the tale needs to happen somewhere. */
export function landmarks(into: Builder) {
  greatTree(into);
  archiveGate(into);
  scaleTower(into);
  ruins(into);
  forge(into);
  hall(into);
  for (const [x, y, z] of Object.values(BRAZIERS)) {
    tower(into, x, y - BOWL * BRAZIER_SIZE, z, BRAZIER_SIZE);
  }
}
