/**
 * Writes THIRD_PARTY_NOTICES.md from the inventory of assets and the packages that end up in
 * the game, and copies their licences to licenses/.
 *
 *   node scripts/assets/notices.ts            writes them
 *   node scripts/assets/notices.ts --check    fails if they are out of date
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { format } from 'prettier';

interface Source {
  id: string;
  type: 'model' | 'animation' | 'audio' | 'music' | 'texture';
  title: string;
  author: string;
  page: string;
  license: string;
  licenseUrl: string;
  sha256: string;
}
interface Package {
  name: string;
  version: string;
  license: string;
  homepage?: string;
}

const ALLOWED_ASSETS = ['CC0-1.0', 'CC-BY-4.0'];
const ALLOWED_CODE = [
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'Zlib',
  'OFL-1.1',
];
const KINDS: Record<Source['type'], string> = {
  model: 'Modelos',
  animation: 'Animaciones',
  audio: 'Sonidos',
  music: 'Música',
  texture: 'Fotografías de materiales',
};
/** npm may leave a package inside the one that asked for it. */
const folder = (name: string) => {
  const found = [`node_modules/${name}`, `node_modules/react-dom/node_modules/${name}`].find(
    (path) => existsSync(`${path}/package.json`),
  );
  if (!found) throw new Error(`${name}: no está instalado`);
  return found;
};
const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;

const sources = read<Source[]>('scripts/assets/sources.json');
for (const { id, type, license, sha256 } of sources) {
  if (!ALLOWED_ASSETS.includes(license))
    throw new Error(`${id}: licencia no admitida (${license})`);
  if (!(type in KINDS)) throw new Error(`${id}: tipo desconocido (${type})`);
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`${id}: falta su huella`);
}

const game = read<{ dependencies: Record<string, string> }>('package.json');
// React brings its scheduler along, and Three.js a copy of the decoder of the models.
const packages = [...Object.keys(game.dependencies), 'scheduler', 'meshoptimizer']
  .sort()
  .map((name) => {
    const info = read<Package>(`${folder(name)}/package.json`);
    if (!ALLOWED_CODE.includes(info.license))
      throw new Error(`${name}: licencia no admitida (${info.license})`);
    return info;
  });

let page = `# Recursos y programas de terceros

Generado por \`scripts/assets/notices.ts\`. No lo edites a mano.

Todo es gratuito y sin regalías. Los originales no están en el repositorio: \`npm run assets:fetch\` los descarga y comprueba su huella SHA-256.

`;
for (const [type, title] of Object.entries(KINDS)) {
  page += `## ${title}\n\n| Obra | Autor | Licencia | SHA-256 |\n| --- | --- | --- | --- |\n`;
  for (const s of sources.filter((source) => source.type === type))
    page += `| [${s.title}](${s.page}) | ${s.author} | [${s.license}](${s.licenseUrl}) | \`${s.sha256.slice(0, 16)}…\` |\n`;
  page += '\n';
}
page += `## Hecho para este juego

Puente, ruinas, baliza, taller, piedras grabadas y centinela (\`scripts/assets/blender/\`), con piezas y texturas CC0 de los paquetes de arriba. Terreno, río, hierba, abetos, cielo, niebla y letras se dibujan por código.

## Programas incluidos

| Paquete | Versión | Licencia |
| --- | --- | --- |
`;
for (const p of packages)
  page += `| [${p.name}](licenses/${p.name.replace(/[@/]/g, '_')}.txt) | ${p.version} | ${p.license} |\n`;

const files = new Map([['THIRD_PARTY_NOTICES.md', await format(page, { parser: 'markdown' })]]);
for (const { name } of packages) {
  const path = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license']
    .map((file) => `${folder(name)}/${file}`)
    .find((file) => existsSync(file));
  if (!path) throw new Error(`${name}: no trae su licencia`);
  files.set(
    `licenses/${name.replace(/[@/]/g, '_')}.txt`,
    readFileSync(path, 'utf8').replaceAll('\r\n', '\n'),
  );
}

// The same, in one plain page, goes with the game wherever it is published.
files.set(
  'public/licenses.txt',
  [...files].map(([path, text]) => `${path}\n${'='.repeat(path.length)}\n\n${text}`).join('\n\n'),
);

mkdirSync('licenses', { recursive: true });
let stale = 0;
for (const [path, text] of files) {
  const now = existsSync(path) ? readFileSync(path, 'utf8').replaceAll('\r\n', '\n') : null;
  if (now === text) continue;
  stale++;
  if (process.argv.includes('--check')) console.error(`Desfasado: ${path}`);
  else writeFileSync(path, text);
}
if (stale && process.argv.includes('--check')) process.exit(1);
console.log(
  `${sources.length} recursos y ${packages.length} paquetes, todos con licencia admitida.`,
);
