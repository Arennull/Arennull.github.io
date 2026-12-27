/**
 * Downloads every free source listed in sources.json into .cache/assets/<id>/.
 *
 *   node scripts/assets/fetch.ts            downloads what is missing and checks every hash
 *   node scripts/assets/fetch.ts --record   also writes the hash of sources that have none yet
 *
 * The originals never go into git: only the optimised selection in public/assets does.
 */
import { createHash } from 'node:crypto';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface Source {
  id: string;
  type: 'model' | 'animation' | 'audio' | 'music' | 'texture' | 'sky';
  title: string;
  author: string;
  page: string;
  /** null when the author only offers it through a page: it has to be placed by hand. */
  url: string | null;
  license: string;
  licenseUrl: string;
  file: string;
  sha256: string | null;
}

const LIST = 'scripts/assets/sources.json';
const CACHE = '.cache/assets';
const record = process.argv.includes('--record');
const sources = JSON.parse(readFileSync(LIST, 'utf8')) as Source[];

const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

async function fetchOne(source: Source) {
  const target = join(CACHE, source.id, source.file);
  if (!existsSync(target)) {
    if (!source.url) throw new Error(`falta ${target}: descárgalo de ${source.page}`);
    mkdirSync(dirname(target), { recursive: true });
    const answer = await fetch(source.url, { headers: { 'user-agent': 'asset-fetch/1.0' } });
    if (!answer.ok || !answer.body) throw new Error(`${answer.status} en ${source.url}`);
    await pipeline(Readable.fromWeb(answer.body as never), createWriteStream(`${target}.part`));
    if (source.sha256 && source.sha256 !== hash(`${target}.part`)) {
      rmSync(`${target}.part`);
      throw new Error(`lo descargado de ${source.url} no es lo esperado`);
    }
    renameSync(`${target}.part`, target);
  }
  const found = hash(target);
  if (source.sha256 && source.sha256 !== found) throw new Error(`hash distinto en ${target}`);
  if (!source.sha256 && !record) throw new Error(`sin hash registrado: ${source.id}`);
  source.sha256 = found;
}

const failures: string[] = [];
const queue = [...sources];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let source = queue.shift(); source; source = queue.shift()) {
      try {
        await fetchOne(source);
        console.log('ok   ', source.id);
      } catch (error) {
        failures.push(source.id);
        console.error('FALLO', source.id, error instanceof Error ? error.message : error);
      }
    }
  }),
);
if (record) writeFileSync(LIST, `${JSON.stringify(sources, null, 2)}\n`);
if (failures.length) process.exitCode = 1;
