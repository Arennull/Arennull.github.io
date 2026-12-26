import * as THREE from 'three';
import { seeded } from '../lib/random';
import {
  Builder,
  DARK_STONE,
  PINE,
  PLASTER,
  ROOF,
  TRUNK,
  WINDOW,
  WOOD,
  at,
  tower,
} from './builder';
import { Knight } from './knight';
import { BRAZIERS, giant, landmarks, scaleBeam } from './landmarks';
import { shotOf } from './shots';
import {
  groundMaterial,
  propMaterial,
  skyMaterial,
  waterGeometry,
  waterMaterial,
  wornMaterial,
  type Light,
} from './surface';
import { PLACES, TRIALS } from '../game/places';
import {
  BEACON,
  BRIDGE,
  BRIDGE_HEIGHT,
  CHAIN,
  HALF,
  HOUSES,
  SITES,
  VILLAGE,
  ground,
  noise,
  riverX,
  roadDistance,
  slope,
} from './terrain';

const GROUND_STEPS = 230;
const TREE_TRIES = 9000;
/** Nothing grows between the camera and what the traveller has come to see: x, z and radius. */
const CLEARINGS = [
  ...PLACES.flatMap((id): [number, number, number][] => {
    const { at: spot, stop } = SITES[id];
    const [x, , z] = shotOf(id).from;
    return [
      [spot[0] * 0.35 + stop[0] * 0.65, spot[1] * 0.35 + stop[1] * 0.65, 17],
      [x, z, 9],
      [(x + stop[0]) / 2, (z + stop[1]) / 2, 9],
    ];
  }),
  // From each fire to the peak that answers it.
  ...TRIALS.flatMap((id, i): [number, number, number][] => {
    const [x, , z] = BRAZIERS[id];
    const [dx, dz] = [CHAIN[i]![0] - x, CHAIN[i]![2] - z];
    const far = Math.hypot(dx, dz);
    return Array.from({ length: 13 }, (_, n) => {
      const along = n * 6 - 30;
      return [x + (dx / far) * along, z + (dz / far) * along, 7 + Math.max(0, along) * 0.12];
    });
  }),
];

function groundGeometry(): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(HALF * 2, HALF * 2, GROUND_STEPS, GROUND_STEPS);
  plane.rotateX(-Math.PI / 2);
  const position = plane.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    position.setY(i, ground(position.getX(i), position.getZ(i)));
  }
  plane.computeVertexNormals();
  return plane;
}

function house(into: Builder, x: number, z: number, turn: number, size: number) {
  const y = ground(x, z) - 0.3;
  const place = at(x, y, z, turn);
  const box = (w: number, h: number, d: number, ox: number, oy: number, oz: number) =>
    new THREE.BoxGeometry(w, h, d).translate(ox, oy, oz);
  into.add(box(4 * size, 2.6 * size, 3.2 * size, 0, 1.3 * size, 0), PLASTER, 'stone', place);
  // A cone with four sides, turned and stretched, is a hipped roof.
  into.add(
    new THREE.ConeGeometry(3.1 * size, 2.3 * size, 4)
      .rotateY(Math.PI / 4)
      .scale(1.15, 1, 0.95)
      .translate(0, 3.7 * size, 0),
    ROOF,
    'roof',
    place,
  );
  into.add(box(0.9, 1.7, 0.1, 0, 0.95, 1.62 * size), WOOD, 'wood', place);
  into.add(box(0.75, 0.75, 0.1, 1.2 * size, 1.5 * size, 1.62 * size), WINDOW, 'fire', place);
  into.add(box(0.6, 1.7, 0.6, 1.1 * size, 4.1 * size, -0.5 * size), DARK_STONE, 'stone', place);
}

function props(): THREE.BufferGeometry {
  const into = new Builder();
  for (const { x, z, turn, size } of HOUSES) house(into, x, z, turn, size);

  tower(into, BEACON[0], ground(...BEACON), BEACON[1], 1);
  for (const [x, y, z] of CHAIN) tower(into, x, y, z, 1.5);

  // The bridge: a deck, its rails and the posts under them.
  const [bx, bz] = BRIDGE;
  const plank = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    into.add(new THREE.BoxGeometry(w, h, d), WOOD, 'wood', at(bx + x, y, bz + z));
  plank(24, 0.35, 3.8, 0, BRIDGE_HEIGHT - 0.2, 0);
  for (const side of [-1.8, 1.8]) {
    plank(24, 0.18, 0.18, 0, BRIDGE_HEIGHT + 1, side);
    for (let x = -10; x <= 10; x += 4) plank(0.3, 5, 0.3, x, BRIDGE_HEIGHT - 1.4, side);
  }

  // Standing stones behind the beacon, where they never hide the traveller.
  const random = seeded(12);
  for (let i = 0; i < 9; i++) {
    const angle = -Math.PI * (0.02 + (i / 8) * 0.86);
    const [x, z] = [BEACON[0] + Math.cos(angle) * 9, BEACON[1] + Math.sin(angle) * 9];
    if (roadDistance(x, z) < 2) continue;
    into.add(
      new THREE.BoxGeometry(0.9, 2 + random() * 1.6, 0.6),
      DARK_STONE,
      'stone',
      at(x, ground(x, z) + 0.7, z, angle),
    );
  }
  landmarks(into);
  return into.build();
}

function treeGeometry(): THREE.BufferGeometry {
  const none = new THREE.Matrix4();
  const layer = (radius: number, height: number, y: number) =>
    new THREE.ConeGeometry(radius, height, 6).translate(0, y, 0);
  return new Builder()
    .add(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 5).translate(0, 0.6, 0), TRUNK, 'wood', none)
    .add(layer(1.5, 2.4, 2.2), PINE, 'forest', none)
    .add(layer(1.15, 2.1, 3.5), PINE, 'forest', none)
    .add(layer(0.75, 1.8, 4.7), PINE, 'forest', none)
    .build();
}

/** Trees grow in clumps, away from roads, houses, water and cliffs. */
function plantTrees(tries: number): THREE.Matrix4[] {
  const random = seeded(77);
  const trees: THREE.Matrix4[] = [];
  for (let i = 0; i < tries; i++) {
    const [x, z, chance, size] = [
      (random() - 0.5) * 330,
      (random() - 0.5) * 330,
      random(),
      0.75 + random() * 0.85,
    ];
    const height = ground(x, z);
    const forest = Math.hypot(x - SITES.forest.at[0], z - SITES.forest.at[1]);
    const woods =
      noise(x * 0.028 + 9, z * 0.028 + 3) + (Math.abs(x) > 60 ? 0.12 : 0) + (forest < 48 ? 0.3 : 0);
    if (
      woods < 0.45 + chance * 0.4 ||
      height < 1.4 ||
      height > 40 ||
      roadDistance(x, z) < 4 ||
      Math.abs(x - riverX(z)) < 9 ||
      Math.hypot(x - VILLAGE[0], z - VILLAGE[1]) < 19 ||
      Math.hypot(x - BEACON[0], z - BEACON[1]) < 15 ||
      CLEARINGS.some(([cx, cz, clear]) => Math.hypot(x - cx, z - cz) < clear) ||
      slope(x, z) > 1
    ) {
      continue;
    }
    trees.push(at(x, height - 0.2, z, chance * 6).scale(new THREE.Vector3(size, size * 1.1, size)));
  }
  return trees;
}

/** The valley and all that is built in it. */
export function buildValley(light: Light, lowPower: boolean) {
  const scene = new THREE.Scene();
  const propsMaterial = propMaterial(light);
  const trees = plantTrees(lowPower ? TREE_TRIES / 2 : TREE_TRIES);
  const forest = new THREE.InstancedMesh(treeGeometry(), propsMaterial, trees.length);
  trees.forEach((place, i) => forest.setMatrixAt(i, place));

  const scales = scaleBeam(propsMaterial);
  const seven = giant(propsMaterial);
  const meshes: THREE.Mesh[] = [
    new THREE.Mesh(groundGeometry(), groundMaterial(light)),
    new THREE.Mesh(waterGeometry(), waterMaterial(light)),
    new THREE.Mesh(props(), propsMaterial),
    forest,
    scales,
    seven,
    new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skyMaterial(light)),
  ];
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  // The sky fills only what the rest leaves empty.
  meshes.at(-1)!.renderOrder = 1;

  const worn = wornMaterial(light);
  const knight = new Knight(worn);
  scene.add(knight.group);

  const dispose = () => {
    knight.dispose();
    worn.dispose();
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    forest.dispose();
  };
  return { scene, scales, seven, knight, dispose };
}
