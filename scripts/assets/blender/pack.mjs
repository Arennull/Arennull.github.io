/**
 * Slims the exported structures with KHR_mesh_quantization and KHR_texture_transform (both read by
 * three.js without extra decoders) and gathers their collision shapes into structures.json.
 * The big one-off buildings also get 16-bit positions, undone by their node transform; the small
 * pieces keep float positions so that their geometry can be instanced as it is.
 *
 *   node scripts/assets/blender/pack.mjs      (after the builders)
 */
/* global console */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import {
  ALL_EXTENSIONS,
  KHRMeshQuantization,
  KHRTextureTransform,
} from '@gltf-transform/extensions';
import { dedup, prune, quantize, weld } from '@gltf-transform/functions';

const OUT = '.cache/assets/build/structures';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const BIG = /^(house_|workshop|bridge|ruins)/;
const shapes = {};

/** Brings tiling coordinates into 0..1 so that they fit in 16 bits; the material scales them back. */
function fitTexcoords(doc) {
  const transform = doc.createExtension(KHRTextureTransform);
  const primitives = doc
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives());
  for (const material of doc.getRoot().listMaterials()) {
    const info = material.getBaseColorTextureInfo();
    if (!info || material.getName() === 'rune_panel') continue;
    const accessors = new Set(
      primitives
        .filter((p) => p.getMaterial() === material)
        .map((p) => p.getAttribute('TEXCOORD_0')),
    );
    const low = [Infinity, Infinity];
    const high = [-Infinity, -Infinity];
    for (const accessor of accessors) {
      accessor.getArray().forEach((value, i) => {
        low[i % 2] = Math.min(low[i % 2], value);
        high[i % 2] = Math.max(high[i % 2], value);
      });
    }
    // The textures repeat, so whole turns can be left out of the offset.
    const offset = low.map(Math.floor);
    const span = Math.max(1, high[0] - offset[0], high[1] - offset[1]);
    for (const accessor of accessors)
      accessor.setArray(accessor.getArray().map((value, i) => (value - offset[i % 2]) / span));
    info.setExtension(
      'KHR_texture_transform',
      transform.createTransform().setOffset(offset).setScale([span, span]),
    );
  }
}

let total = 0;

for (const file of readdirSync(`${OUT}/parts`).sort()) {
  const name = file.replace('.json', '');
  shapes[name] = JSON.parse(readFileSync(`${OUT}/parts/${file}`, 'utf8'));
  const path = `${OUT}/${name}.glb`;
  const doc = await io.read(path);
  // Already packed: packing twice would wrap the coordinates a second time.
  const normals = doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('NORMAL');
  if (!(normals.getArray() instanceof Float32Array)) {
    total += statSync(path).size;
    continue;
  }
  await doc.transform(prune(), weld());
  fitTexcoords(doc);
  const pattern = BIG.test(name)
    ? /^(POSITION|NORMAL|TEXCOORD|COLOR)(_\d+)?$/
    : /^(NORMAL|TEXCOORD|COLOR)(_\d+)?$/;
  await doc.transform(
    quantize({
      pattern,
      quantizePosition: 16,
      quantizeNormal: 8,
      quantizeTexcoord: 16,
      quantizeColor: 8,
    }),
    weld(),
    dedup(),
  );
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  await io.write(path, doc);
  total += statSync(path).size;
  console.log(name, Math.round(statSync(path).size / 1024), 'KB', shapes[name].triangles, 'tris');
}
writeFileSync(`${OUT}/structures.json`, JSON.stringify(shapes, null, 1));
console.log('total', (total / 1048576).toFixed(2), 'MB');
