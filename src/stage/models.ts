import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Loads several files and tells how much of all of them has arrived. */
export async function loadModels<K extends string>(
  base: string,
  names: readonly K[],
  report: (share: number) => void,
): Promise<Record<K, GLTF>> {
  let done = 0;
  const entries = await Promise.all(
    names.map(async (name) => {
      const file = await loader.loadAsync(`${base}${name}.glb`);
      report(++done / names.length);
      return [name, file] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<K, GLTF>;
}

const plain = (from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
  const out = new Float32Array(from.count * size);
  for (let i = 0; i < from.count; i++)
    for (let k = 0; k < size; k++) out[i * size + k] = from.getComponent(i, k);
  return new THREE.BufferAttribute(out, size);
};

/**
 * The shape of a mesh in plain numbers and in the space of its file: what comes compressed
 * cannot be moved nor joined. The place of its picture is written into its coordinates.
 */
export function solidGeometry(mesh: THREE.Mesh, under?: THREE.Object3D): THREE.BufferGeometry {
  const from = mesh.geometry;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', plain(from.getAttribute('position'), 3));
  out.setAttribute('normal', plain(from.getAttribute('normal'), 3));
  const uv = from.getAttribute('uv');
  if (uv) {
    const flat = plain(uv, 2);
    const { map, normalMap } = mesh.material as THREE.MeshStandardMaterial;
    const picture = map ?? normalMap;
    if (picture) {
      picture.updateMatrix();
      flat.applyMatrix3(picture.matrix);
    }
    out.setAttribute('uv', flat);
  }
  const color = from.getAttribute('color');
  if (color) out.setAttribute('color', plain(color, 3));
  if (from.index) out.setIndex(new THREE.BufferAttribute(Uint32Array.from(from.index.array), 1));
  const place = under
    ? under.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
    : mesh.matrixWorld;
  return out.applyMatrix4(place);
}

/** The same picture with its transform already used. */
export function atRest(texture: THREE.Texture | null): THREE.Texture | null {
  if (!texture) return null;
  const copy = texture.clone();
  copy.offset.set(0, 0);
  copy.repeat.set(1, 1);
  copy.rotation = 0;
  copy.anisotropy = 8;
  return copy;
}
