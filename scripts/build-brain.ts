/**
 * Builds src/data/brain.json: embeds every knowledge fragment, prepared query,
 * rune and echo, links nearest neighbours and projects to 3D.
 *
 * Run with `npm run build:brain` after editing anything under content/.
 * The first run downloads the embedding model (~120 MB) into the local cache.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pipeline } from '@huggingface/transformers';
import { UMAP } from 'umap-js';
import { knowledge } from '../content/knowledge';
import { queries } from '../content/queries';
import { echoes, runes } from '../content/runes';
import { seeded } from '../src/lib/random';
import { LANGS, type BrainData, type L10n } from '../src/lib/types';
import { cosine, encodeVec, meanVec, normalize, type Vec } from '../src/lib/vector';

const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const NEIGHBOURS = 3;
/** Half-axes of the volume the neurons are packed into (x, y, z). */
const BRAIN_AXES = [0.6, 0.4, 0.74] as const;

const extractor = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });

async function embed(texts: string[]): Promise<Vec[]> {
  const out: Vec[] = [];
  for (let i = 0; i < texts.length; i += 16) {
    const batch = texts.slice(i, i + 16);
    const tensor = await extractor(batch, { pooling: 'mean', normalize: true });
    for (const row of tensor.tolist() as number[][]) out.push(normalize(row));
  }
  return out;
}

/** One vector per item: the mean of its embeddings in every language. */
async function embedAllLangs(items: L10n[]): Promise<Vec[]> {
  const perLang: Vec[][] = [];
  for (const lang of LANGS) perLang.push(await embed(items.map((i) => i[lang])));
  return items.map((_, i) => meanVec(perLang.map((vecs) => vecs[i]!)));
}

console.log(`Embedding ${knowledge.length} fragments…`);
const nodeVecs = await embedAllLangs(
  knowledge.map(
    (n) => Object.fromEntries(LANGS.map((l) => [l, `${n.title[l]}. ${n.text[l]}`])) as L10n,
  ),
);

// Nearest-neighbour edges.
const edgeMap = new Map<string, [number, number, number]>();
nodeVecs.forEach((v, i) => {
  nodeVecs
    .map((other, j) => ({ j, sim: j === i ? -1 : cosine(v, other) }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, NEIGHBOURS)
    .forEach(({ j, sim }) => {
      const [a, b] = i < j ? [i, j] : [j, i];
      edgeMap.set(`${a}-${b}`, [a, b, Math.round(sim * 1000) / 1000]);
    });
});

// 3D layout.
const umap = new UMAP({
  nComponents: 3,
  nNeighbors: 8,
  minDist: 0.45,
  spread: 1.2,
  random: seeded(1887),
});
const raw = umap.fit(nodeVecs.map((v) => Array.from(v)));
const centre = [0, 1, 2].map((d) => raw.reduce((s, p) => s + p[d]!, 0) / raw.length);
const centred = raw.map((p) => p.map((x, d) => x - centre[d]!));
const maxRadius = Math.max(...centred.map((p) => Math.hypot(p[0]!, p[1]!, p[2]!)));
// UMAP packs most points near the centre; a square root on the radius spreads them out.
const positions = centred.map(
  (p) =>
    p.map((x, d) => {
      const radius = Math.hypot(p[0]!, p[1]!, p[2]!) / maxRadius || 1;
      return (
        Math.round((x / maxRadius) * (Math.sqrt(radius) / radius) * BRAIN_AXES[d]! * 1000) / 1000
      );
    }) as [number, number, number],
);

console.log('Embedding queries, runes and echoes…');
const queryVecs = await embedAllLangs(queries.map((q) => q.question));

/**
 * Single words all lean the same way, and some lean so much that they look close
 * to everything. Taking their mean away leaves what tells each one apart.
 */
const wordVecs = await embedAllLangs([...runes, ...echoes].map((r) => r.word));
const common = wordVecs[0]!.map(
  (_, d) => wordVecs.reduce((s, v) => s + v[d]!, 0) / wordVecs.length,
);
const wordCodes = wordVecs.map((v) => encodeVec(normalize(v.map((x, d) => x - common[d]!))));

const data: BrainData = {
  model: MODEL,
  dims: nodeVecs[0]!.length,
  nodes: knowledge.map((n, i) => ({ id: n.id, pos: positions[i]!, vec: encodeVec(nodeVecs[i]!) })),
  edges: [...edgeMap.values()],
  queries: queries.map((q, i) => ({ id: q.id, vec: encodeVec(queryVecs[i]!) })),
  runes: runes.map((r, i) => ({ id: r.id, vec: wordCodes[i]! })),
  echoes: echoes.map((e, i) => ({ id: e.id, vec: wordCodes[runes.length + i]! })),
};

const target = fileURLToPath(new URL('../src/data/brain.json', import.meta.url));
writeFileSync(target, JSON.stringify(data));
console.log(
  `Wrote ${target}: ${data.nodes.length} nodes, ${data.edges.length} edges, ${data.dims} dims.`,
);
