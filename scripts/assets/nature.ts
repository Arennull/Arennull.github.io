/**
 * Gathers the trees, bushes and stones of the game in one file, each with a light copy for
 * the distance.
 *
 *   node scripts/assets/nature.ts      (after fetch.ts and textures.py)
 */
import { globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Document, NodeIO, type Material, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const CACHE = '.cache/assets';
const OUT = `${CACHE}/build`;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const MODELS: Record<string, string> = {
  oak_a: 'CommonTree_1',
  oak_b: 'CommonTree_3',
  oak_c: 'CommonTree_5',
  pine_a: 'Pine_1',
  pine_b: 'Pine_3',
  pine_c: 'Pine_5',
  bare: 'DeadTree_1',
  twisted: 'TwistedTree_1',
  bush: 'Bush_Common',
  bush_flowers: 'Bush_Common_Flowers',
  fern: 'Fern_1',
  rock_a: 'Rock_Medium_1',
  rock_b: 'Rock_Medium_2',
  rock_c: 'Rock_Medium_3',
};
/** Material of the pack: what it is called here, and its textures. */
const MATERIALS: Record<string, { name: string; map: string; normal?: string; cut?: boolean }> = {
  Bark_NormalTree: { name: 'bark', map: 'bark', normal: 'bark_normal' },
  Bark_TwistedTree: { name: 'bark_twisted', map: 'bark_twisted', normal: 'bark_twisted_normal' },
  Bark_DeadTree: { name: 'bark_dead', map: 'bark_dead' },
  Leaves_NormalTree: { name: 'leaves_oak', map: 'leaves_oak', cut: true },
  Leaves_Pine: { name: 'leaves_pine', map: 'leaves_pine', cut: true },
  Leaves_TwistedTree: { name: 'leaves_twisted', map: 'leaves_twisted', cut: true },
  Leaves: { name: 'herbs', map: 'herbs', cut: true },
  Flowers: { name: 'flowers', map: 'flowers', cut: true },
  Rocks: { name: 'rocks', map: 'rocks' },
};

interface Shape {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
}

function shapeOf(primitive: Primitive): Shape {
  const read = (key: string, size: number) => {
    const from = primitive.getAttribute(key)!;
    const out = new Float32Array(from.getCount() * size);
    const el: number[] = [0, 0, 0, 0];
    for (let i = 0; i < from.getCount(); i++)
      out.set(from.getElement(i, el).slice(0, size), i * size);
    return out;
  };
  return {
    position: read('POSITION', 3),
    normal: read('NORMAL', 3),
    uv: read('TEXCOORD_0', 2),
    index: Uint32Array.from(primitive.getIndices()!.getArray()!),
  };
}

/** Only the vertices that are still used. */
function compact(shape: Shape): Shape {
  const to = new Map<number, number>();
  const index = shape.index.map((v) => {
    if (!to.has(v)) to.set(v, to.size);
    return to.get(v)!;
  });
  const pick = (from: Float32Array, size: number) => {
    const out = new Float32Array(to.size * size);
    for (const [old, now] of to) out.set(from.subarray(old * size, (old + 1) * size), now * size);
    return out;
  };
  return {
    position: pick(shape.position, 3),
    normal: pick(shape.normal, 3),
    uv: pick(shape.uv, 2),
    index,
  };
}

/** Of every `keep` leaves one stays, larger: from afar it is the same tree. */
function thinLeaves(shape: Shape, keep: number, grow: number): Shape {
  const parent = Uint32Array.from({ length: shape.position.length / 3 }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let i = 0; i < shape.index.length; i += 3) {
    parent[root(shape.index[i + 1]!)] = root(shape.index[i]!);
    parent[root(shape.index[i + 2]!)] = root(shape.index[i]!);
  }
  const leaves = new Map<number, number[]>();
  for (let i = 0; i < parent.length; i++) {
    const list = leaves.get(root(i));
    if (list) list.push(i);
    else leaves.set(root(i), [i]);
  }
  const position = shape.position.slice();
  const stay = new Set<number>();
  let turn = 0;
  for (const [id, vertices] of leaves) {
    if (turn++ % keep) continue;
    stay.add(id);
    const middle = [0, 1, 2].map(
      (k) => vertices.reduce((sum, v) => sum + position[v * 3 + k]!, 0) / vertices.length,
    );
    for (const v of vertices)
      for (let k = 0; k < 3; k++)
        position[v * 3 + k] = middle[k]! + (position[v * 3 + k]! - middle[k]!) * grow;
  }
  const index = shape.index.filter((_, i) => stay.has(root(shape.index[i - (i % 3)]!)));
  return compact({ ...shape, position, index });
}

function simplify(shape: Shape, share: number): Shape {
  const target = Math.max(36, Math.floor((shape.index.length * share) / 3) * 3);
  const [index] = MeshoptSimplifier.simplifySloppy(
    shape.index,
    shape.position,
    3,
    null,
    target,
    0.2,
  );
  return compact({ ...shape, index });
}

/** Normals that point out of the crown: light falls on it as on a cloud, not leaf by leaf. */
function roundNormals(shape: Shape, middle: readonly number[]) {
  for (let i = 0; i < shape.normal.length; i += 3) {
    const out = [0, 1, 2].map((k) => shape.position[i + k]! - middle[k]!);
    const far = Math.hypot(...out) || 1;
    const mixed = out.map((v, k) => (v / far) * 0.8 + shape.normal[i + k]! * 0.2);
    const long = Math.hypot(...mixed) || 1;
    for (let k = 0; k < 3; k++) shape.normal[i + k] = mixed[k]! / long;
  }
}

await MeshoptSimplifier.ready;
const out = new Document();
const buffer = out.createBuffer();
const scene = out.createScene('nature');
out.createExtension(EXTTextureWebP).setRequired(true);
const made = new Map<string, Material>();
const texture = (file: string) =>
  out
    .createTexture(file)
    .setImage(readFileSync(`${OUT}/textures/${file}.webp`))
    .setMimeType('image/webp');
function material(from: string): Material {
  const found = made.get(from);
  if (found) return found;
  const spec = MATERIALS[from];
  if (!spec) throw new Error(`Material desconocido: ${from}`);
  const next = out
    .createMaterial(spec.name)
    .setBaseColorTexture(texture(spec.map))
    .setMetallicFactor(0)
    .setRoughnessFactor(0.92);
  if (spec.normal) next.setNormalTexture(texture(spec.normal));
  if (spec.cut) next.setAlphaMode('MASK').setAlphaCutoff(0.45).setDoubleSided(true);
  made.set(from, next);
  return next;
}
const accessor = (type: 'VEC2' | 'VEC3' | 'SCALAR', array: Float32Array | Uint32Array) =>
  out
    .createAccessor()
    .setType(type)
    .setArray(array as Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>)
    .setBuffer(buffer);

for (const [name, model] of Object.entries(MODELS)) {
  const [file] = globSync(`${CACHE}/quaternius-nature/x/glTF/${model}.gltf`);
  if (!file) throw new Error(`No está: ${model}`);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  for (const key of ['images', 'textures', 'samplers']) delete json[key];
  json.materials = json.materials.map(({ name: id }: { name: string }) => ({ name: id }));
  const resources: Record<string, Uint8Array<ArrayBuffer>> = {};
  for (const { uri } of json.buffers)
    resources[uri] = new Uint8Array(readFileSync(join(dirname(file), decodeURIComponent(uri))));
  const from = await io.readJSON({ json, resources });
  const near = out.createMesh(name);
  const far = out.createMesh(`${name}_far`);
  const count = [0, 0];
  for (const primitive of from.getRoot().listMeshes()[0]!.listPrimitives()) {
    const id = primitive.getMaterial()!.getName();
    const shape = shapeOf(primitive);
    const leafy = id.startsWith('Leaves_');
    if (leafy) {
      const ys = shape.position.filter((_, i) => i % 3 === 1);
      const [low, high] = [Math.min(...ys), Math.max(...ys)];
      roundNormals(shape, [0, low + (high - low) * 0.35, 0]);
    }
    // The skirts of a pine are few and large: they stay whole.
    const light =
      id === 'Leaves_Pine'
        ? shape
        : MATERIALS[id]?.cut
          ? thinLeaves(shape, 4, 1.8)
          : simplify(shape, name.startsWith('rock') ? 0.35 : name === 'bare' ? 0.3 : 0.1);
    for (const [i, [mesh, s]] of (
      [
        [near, shape],
        [far, light],
      ] as const
    ).entries()) {
      count[i]! += s.index.length / 3;
      mesh.addPrimitive(
        out
          .createPrimitive()
          .setAttribute('POSITION', accessor('VEC3', s.position))
          .setAttribute('NORMAL', accessor('VEC3', s.normal))
          .setAttribute('TEXCOORD_0', accessor('VEC2', s.uv))
          .setIndices(accessor('SCALAR', s.index))
          .setMaterial(material(id)),
      );
    }
  }
  scene.addChild(out.createNode(name).setMesh(near));
  scene.addChild(out.createNode(`${name}_far`).setMesh(far));
  console.log(name, count.join(' / '), 'triángulos');
}
await out.transform(dedup(), prune());
await io.write(`${OUT}/nature.glb`, out);
