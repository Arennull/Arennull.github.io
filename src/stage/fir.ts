import * as THREE from 'three';

/** Photographed needles on folded cards, whorl over whorl. */
interface Shape {
  tall: number;
  /** Length of the lowest boughs. */
  wide: number;
  /** Height at which the green begins, from 0 to 1. */
  from: number;
  whorls: number;
  arms: number;
  seed: number;
}
// The green begins above head height, or the camera would end up among the needles.
const SHAPES: Record<string, Shape> = {
  pine_a: { tall: 9.2, wide: 2.4, from: 0.33, whorls: 24, arms: 7, seed: 3 },
  pine_b: { tall: 11, wide: 2.2, from: 0.3, whorls: 26, arms: 6, seed: 11 },
  pine_c: { tall: 7.6, wide: 2.1, from: 0.38, whorls: 19, arms: 7, seed: 29 },
};
export const isFir = (model: string) => model.replace('_far', '') in SHAPES;

/** A fir as the file would give it: a trunk and its boughs. */
export function growFir(model: string, bough: THREE.Texture): THREE.Group {
  const far = model.endsWith('_far');
  const shape = SHAPES[model.replace('_far', '')]!;
  const { tall, wide, from } = shape;
  const whorls = far ? Math.round(shape.whorls * 0.6) : shape.whorls;
  const arms = far ? shape.arms - 1 : shape.arms;
  let seed = shape.seed;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  random();
  const positions: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const crown = (1 - t) ** 0.8;
    for (let arm = 0; arm < arms; arm++) {
      // Some boughs have broken off with the years.
      if (!far && random() < 0.12) continue;
      const turn = ((arm + random() * 0.7) / arms) * Math.PI * 2 + w * 1.1;
      const long = (crown * wide + 0.28) * (0.6 + random() * 0.55);
      const high = tall * (from + (0.985 - from) * t) + (random() - 0.5) * 0.5;
      // The low ones hang and the high ones reach up.
      const rise = -0.42 + t * 0.95 + (random() - 0.5) * 0.2;
      const half = long * (far ? 0.46 : 0.31);
      const fold = half * (0.35 + random() * 0.4);
      const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
      const first = positions.length / 3;
      const steps = far ? 1 : 2;
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const out = s * long;
        const y = high + out * rise - s * s * long * 0.2 + (i === steps ? long * 0.05 : 0);
        for (const side of [-1, 0, 1]) {
          positions.push(
            dx * out - dz * side * half,
            y - Math.abs(side) * fold,
            dz * out + dx * side * half,
          );
          uv.push(s, 0.5 + side * 0.5);
        }
        if (i === 0) continue;
        const at = first + (i - 1) * 3;
        for (const k of [0, 1])
          index.push(at + k, at + k + 3, at + k + 1, at + k + 1, at + k + 3, at + k + 4);
      }
    }
  }
  const green = new THREE.BufferGeometry();
  green.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  green.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  green.setIndex(index);
  green.computeVertexNormals();
  const trunk = new THREE.CylinderGeometry(0.02, tall * 0.021, tall, far ? 5 : 8, 3, true);
  trunk.translate(0, tall / 2, 0);
  const coords = trunk.getAttribute('uv');
  for (let i = 0; i < coords.count; i++) coords.setY(i, coords.getY(i) * tall * 0.6);

  const needles = new THREE.MeshStandardMaterial({ map: bough });
  needles.name = 'needles';
  const bark = new THREE.MeshStandardMaterial();
  bark.name = 'bark';
  const tree = new THREE.Group();
  tree.add(new THREE.Mesh(green, needles), new THREE.Mesh(trunk, bark));
  tree.updateMatrixWorld(true);
  return tree;
}
