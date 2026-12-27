import * as THREE from 'three';

/** What people carry in their hands, made here. Everything points up, held at the origin. */

const steel = new THREE.MeshStandardMaterial({
  color: '#9da5a8',
  roughness: 0.36,
  metalness: 0.85,
});
const bronze = new THREE.MeshStandardMaterial({
  color: '#8d6a3b',
  roughness: 0.45,
  metalness: 0.8,
});
const leather = new THREE.MeshStandardMaterial({ color: '#4a3021', roughness: 0.9 });
const wood = new THREE.MeshStandardMaterial({ color: '#7b5a3a', roughness: 0.85 });

function joined(...parts: THREE.Mesh[]): THREE.Group {
  const group = new THREE.Group();
  for (const part of parts) part.castShadow = part.receiveShadow = true;
  group.add(...parts);
  return group;
}
const at = (mesh: THREE.Mesh, y: number) => {
  mesh.position.y = y;
  return mesh;
};

export function makeSword(): THREE.Group {
  // A blade with a ridge along the middle: four faces that meet at the point.
  const rows = [
    [0.05, 0.026],
    [0.45, 0.022],
    [0.68, 0.017],
    [0.79, 0.001],
  ] as const;
  const positions: number[] = [];
  for (const [[y0, w0], [y1, w1]] of rows.slice(1).map((row, i) => [rows[i]!, row] as const))
    for (const [sx, sz] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      const [d0, d1] = [w0 * 0.24 * sz, w1 * 0.24 * sz];
      const quad = [
        [sx * w0, y0, 0],
        [0, y0, d0],
        [0, y1, d1],
        [sx * w1, y1, 0],
      ] as const;
      const order = sx * sz > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const k of order) positions.push(...quad[k]!);
    }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  blade.computeVertexNormals();
  return joined(
    new THREE.Mesh(blade, steel),
    at(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.022, 0.028), bronze), 0.045),
    at(new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0155, 0.15, 10), leather), -0.04),
    at(new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8), bronze), -0.125),
  );
}

export function makeScabbard(): THREE.Group {
  const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.015, 0.74, 8), leather);
  sheath.scale.z = 0.5;
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.033, 0.05, 8), bronze);
  mouth.scale.z = 0.55;
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.008, 0.07, 8), bronze);
  tip.scale.z = 0.6;
  return joined(at(sheath, 0.41), at(mouth, 0.05), at(tip, 0.78));
}

export function makeHammer(): THREE.Group {
  const head = at(new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.13), steel), 0.24);
  return joined(
    at(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.34, 8), wood), 0.08),
    head,
  );
}
