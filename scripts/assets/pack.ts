/**
 * Leaves in public/assets/models only what the game downloads: buildings in one file that
 * shares its textures, and everything compressed with meshopt.
 *
 *   node scripts/assets/pack.ts      (the last step, after all the builders)
 */
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  mergeDocuments,
  meshopt,
  prune,
  resample,
  unpartition,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const BUILD = '.cache/assets/build';
const OUT = 'public/assets/models';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
io.setLogger(new Logger(Logger.Verbosity.ERROR));
mkdirSync(OUT, { recursive: true });

async function save(name: string, document: Document) {
  document.setLogger(new Logger(Logger.Verbosity.ERROR));
  // Names are how the game finds each piece, so nothing is joined nor flattened here.
  await document.transform(
    // Two materials may look the same in the file and not in the game: their name counts.
    dedup({ keepUniqueNames: true }),
    prune({ keepLeaves: true, keepAttributes: true }),
    weld(),
    resample(),
    unpartition(),
    meshopt({
      encoder: MeshoptEncoder,
      level: 'medium',
      quantizePosition: 14,
      quantizeTexcoord: 13,
    }),
  );
  await io.write(`${OUT}/${name}.glb`, document);
  const size = statSync(`${OUT}/${name}.glb`).size;
  console.log(name.padEnd(12), `${Math.round(size / 1024)} KB`);
  return size;
}

/** One file with a scene child for every building, called like its file. */
async function structures(): Promise<Document> {
  const all = new Document();
  const scene = all.createScene('structures');
  const files = readdirSync(`${BUILD}/structures`).filter((file) => file.endsWith('.glb'));
  for (const file of files.sort()) {
    const from = await io.read(`${BUILD}/structures/${file}`);
    const map = mergeDocuments(all, from);
    const root = all.createNode(file.replace('.glb', ''));
    for (const old of from.getRoot().listScenes()) {
      const copy = map.get(old) as typeof scene;
      for (const child of copy.listChildren()) root.addChild(child);
      copy.dispose();
    }
    scene.addChild(root);
  }
  all.getRoot().setDefaultScene(scene);
  return all;
}

let total = await save('structures', await structures());
for (const name of ['nature', 'traveller', 'mara', 'edric', 'sentinel', 'clips'])
  total += await save(name, await io.read(`${BUILD}/${name}.glb`));
console.log('total'.padEnd(12), `${(total / 1048576).toFixed(2)} MB`);
