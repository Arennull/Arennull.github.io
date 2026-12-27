/**
 * Builds the people of the game from the free CC0 packs: outfit, head, hair and one shared
 * skeleton, plus a file with only the animations.
 *
 *   node scripts/assets/characters.ts      (after fetch.ts and textures.py)
 */
import { globSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Document, NodeIO, type Accessor, type Material, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld } from '@gltf-transform/functions';

const CACHE = '.cache/assets';
const OUT = `${CACHE}/build`;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const find = (pattern: string) => {
  const [path] = globSync(`${CACHE}/${pattern}`);
  if (!path) throw new Error(`No está: ${pattern}`);
  return path;
};
const outfit = (name: string) =>
  find(`quaternius-outfits/x/*/Legacy/Exports/glTF*/Outfits/${name}.gltf`);
const base = (name: string) =>
  find(`quaternius-characters/x/*/Base Characters/Godot - UE/${name}.gltf`);
const hair = (name: string) => {
  const rigged = globSync(`${CACHE}/quaternius-characters/x/*/Hairstyles/**/${name}.gltf`).find(
    (path) => !path.includes('Origin at 0'),
  );
  if (!rigged) throw new Error(`No está: ${name}`);
  return rigged;
};

/** Reads only the shapes: the textures are made apart, in textures.py. */
async function readShapes(file: string): Promise<Document> {
  const json = JSON.parse(readFileSync(file, 'utf8'));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  delete json.extensionsRequired;
  json.materials = json.materials?.map(({ name }: { name: string }) => ({ name }));
  const resources: Record<string, Uint8Array<ArrayBuffer>> = {};
  for (const { uri } of json.buffers)
    resources[uri] = new Uint8Array(readFileSync(join(dirname(file), decodeURIComponent(uri))));
  return io.readJSON({ json, resources });
}

type Values = Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
type Look = 'cloth' | 'skin' | 'hair' | 'eyes';
interface Part {
  file: string;
  /** Meshes to leave out, by name. */
  without?: RegExp;
  look?: Look;
  /** Only what moves with the head: the rest is under the clothes. */
  headOnly?: boolean;
}
interface Person {
  cloth: string;
  clothKind: 'ranger' | 'peasant';
  skin: string;
  hair: string;
  hairColour: [number, number, number];
  parts: Part[];
}

const PEOPLE: Record<string, Person> = {
  traveller: {
    cloth: 'traveller',
    clothKind: 'ranger',
    skin: 'head_m',
    hair: 'hair_1',
    hairColour: [0.09, 0.055, 0.035],
    parts: [
      { file: outfit('Male_Ranger') },
      { file: base('Superhero_Male_FullBody'), headOnly: true },
    ],
  },
  mara: {
    cloth: 'mara',
    clothKind: 'peasant',
    skin: 'head_f',
    hair: 'hair_2',
    hairColour: [0.2, 0.06, 0.025],
    parts: [
      { file: outfit('Female_Peasant') },
      { file: base('Superhero_Female_FullBody'), headOnly: true },
      { file: hair('Hair_Long'), look: 'hair' },
    ],
  },
  edric: {
    cloth: 'edric',
    clothKind: 'peasant',
    skin: 'head_m',
    hair: 'hair_1',
    hairColour: [0.42, 0.39, 0.35],
    parts: [
      { file: outfit('Male_Peasant') },
      { file: base('Superhero_Male_FullBody'), headOnly: true },
      { file: hair('Hair_SimpleParted'), look: 'hair' },
      { file: hair('Hair_Beard'), look: 'hair' },
    ],
  },
};

/** What each clip is called in the game, and where it comes from. */
const CLIPS: [library: 1 | 2, from: string, to: string][] = [
  [1, 'Idle_Loop', 'idle'],
  [1, 'Walk_Loop', 'walk'],
  [1, 'Jog_Fwd_Loop', 'jog'],
  [1, 'Sprint_Loop', 'sprint'],
  [1, 'Interact', 'interact'],
  [1, 'PickUp_Table', 'pick_up'],
  [1, 'Fixing_Kneeling', 'kneel'],
  [1, 'Idle_Talking_Loop', 'talk'],
  [1, 'Roll', 'roll'],
  [1, 'Hit_Chest', 'hit'],
  [1, 'Death01', 'fall'],
  [1, 'Sword_Idle', 'guard'],
  [1, 'Sword_Attack', 'slam'],
  [1, 'Sitting_Idle_Loop', 'sit'],
  [2, 'Sword_Regular_A', 'cut_a'],
  [2, 'Sword_Regular_A_Rec', 'cut_a_rest'],
  [2, 'Sword_Regular_B', 'cut_b'],
  [2, 'Sword_Regular_B_Rec', 'cut_b_rest'],
  [2, 'Sword_Regular_C', 'cleave'],
  [2, 'Sword_Block', 'block'],
  [2, 'Idle_Shield_Break', 'stagger'],
  [2, 'Hit_Knockback', 'knocked'],
  [2, 'Idle_FoldArms_Loop', 'arms_folded'],
  [2, 'Idle_Rail_Loop', 'lean'],
  [2, 'TreeChopping_Loop', 'hammer'],
  [2, 'Consume', 'eat'],
  [2, 'Zombie_Walk_Fwd_Loop', 'trudge'],
  [2, 'Zombie_Idle_Loop', 'loom'],
  [2, 'LayToIdle', 'get_up'],
  [2, 'Yes', 'nod'],
];

const lookOf = (material: Material | null): Look => {
  const name = material?.getName() ?? '';
  if (/Eye/.test(name)) return 'eyes';
  if (/Hair/.test(name)) return 'hair';
  return /Superhero|Regular/.test(name) ? 'skin' : 'cloth';
};

/** A copy of a skeleton, by name, in another document. */
function copyBones(to: Document, joints: Node[]) {
  const copies = new Map<string, Node>();
  for (const joint of joints)
    copies.set(
      joint.getName(),
      to
        .createNode(joint.getName())
        .setTranslation(joint.getTranslation())
        .setRotation(joint.getRotation())
        .setScale(joint.getScale()),
    );
  for (const joint of joints)
    for (const child of joint.listChildren()) {
      const copy = copies.get(child.getName());
      if (copy) copies.get(joint.getName())!.addChild(copy);
    }
  return copies;
}

class Pile {
  position: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  joints: number[] = [];
  weights: number[] = [];
  index: number[] = [];
}

async function build(name: string, person: Person) {
  const out = new Document();
  const buffer = out.createBuffer();
  const scene = out.createScene(name);
  out.createExtension(EXTTextureWebP).setRequired(true);
  const piles = new Map<Look, Pile>();

  const docs = await Promise.all(person.parts.map((part) => readShapes(part.file)));
  const skeleton = docs[0]!.getRoot().listSkins()[0]!;
  const order = skeleton.listJoints().map((joint) => joint.getName());
  const bones = copyBones(out, skeleton.listJoints());

  person.parts.forEach((part, at) => {
    const root = docs[at]!.getRoot();
    for (const node of root.listNodes()) {
      const mesh = node.getMesh();
      const skin = node.getSkin();
      if (!mesh || !skin || part.without?.test(mesh.getName())) continue;
      const names = skin.listJoints().map((joint) => joint.getName());
      const isHead = names.map((bone) => bone === 'Head' || bone === 'neck_01');
      const remap = names.map((bone) => order.indexOf(bone));
      if (remap.includes(-1)) throw new Error(`Esqueleto distinto en ${part.file}`);
      for (const primitive of mesh.listPrimitives()) {
        const look = part.look ?? lookOf(primitive.getMaterial());
        const pile = piles.get(look) ?? new Pile();
        piles.set(look, pile);
        const get = (key: string) => primitive.getAttribute(key)!;
        const [position, normal, uv, joints, weights] = [
          get('POSITION'),
          get('NORMAL'),
          get('TEXCOORD_0'),
          get('JOINTS_0'),
          get('WEIGHTS_0'),
        ];
        const start = pile.position.length / 3;
        const kept: boolean[] = [];
        const el = [0, 0, 0, 0];
        for (let i = 0; i < position.getCount(); i++) {
          pile.position.push(...position.getElement(i, el).slice(0, 3));
          pile.normal.push(...normal.getElement(i, el).slice(0, 3));
          pile.uv.push(...uv.getElement(i, el).slice(0, 2));
          const js = joints.getElement(i, [0, 0, 0, 0]);
          const ws = weights.getElement(i, [0, 0, 0, 0]);
          pile.joints.push(...js.map((j) => remap[j]!));
          pile.weights.push(...ws);
          kept.push(js.reduce((sum, j, k) => sum + (isHead[j] ? ws[k]! : 0), 0) > 0.02);
        }
        const index = primitive.getIndices()!;
        for (let i = 0; i < index.getCount(); i += 3) {
          const tri = [0, 1, 2].map((k) => index.getScalar(i + k));
          if (part.headOnly && !tri.every((v) => kept[v])) continue;
          pile.index.push(...tri.map((v) => v + start));
        }
      }
    }
  });

  const texture = (file: string) =>
    out
      .createTexture(file)
      .setImage(readFileSync(`${OUT}/textures/${file}.webp`))
      .setMimeType('image/webp');
  const materials: Record<Look, () => Material> = {
    cloth: () =>
      out
        .createMaterial('cloth')
        .setBaseColorTexture(texture(person.cloth))
        .setNormalTexture(texture(`${person.clothKind}_normal`))
        .setMetallicRoughnessTexture(texture(`${person.clothKind}_orm`))
        .setOcclusionTexture(texture(`${person.clothKind}_orm`)),
    skin: () =>
      out
        .createMaterial('skin')
        .setBaseColorTexture(texture(person.skin))
        .setMetallicFactor(0)
        .setRoughnessFactor(0.75),
    hair: () =>
      out
        .createMaterial('hair')
        .setBaseColorTexture(texture(person.hair))
        .setBaseColorFactor([...person.hairColour, 1])
        .setMetallicFactor(0)
        .setRoughnessFactor(0.7)
        .setDoubleSided(true),
    eyes: () =>
      out
        .createMaterial('eyes')
        .setBaseColorTexture(texture('eyes'))
        .setMetallicFactor(0)
        .setRoughnessFactor(0.25),
  };

  const mesh = out.createMesh(name);
  const accessor = (type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR' | 'MAT4', array: Values) =>
    out
      .createAccessor()
      .setType(type)
      .setArray(array as never)
      .setBuffer(buffer);
  for (const [look, pile] of piles)
    mesh.addPrimitive(
      out
        .createPrimitive()
        .setAttribute('POSITION', accessor('VEC3', new Float32Array(pile.position)))
        .setAttribute('NORMAL', accessor('VEC3', new Float32Array(pile.normal)))
        .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(pile.uv)))
        .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(pile.joints)))
        .setAttribute('WEIGHTS_0', accessor('VEC4', new Float32Array(pile.weights)))
        .setIndices(accessor('SCALAR', new Uint32Array(pile.index)))
        .setMaterial(materials[look]()),
    );

  const skin = out
    .createSkin('body')
    .setInverseBindMatrices(
      accessor('MAT4', new Float32Array(skeleton.getInverseBindMatrices()!.getArray()!)),
    );
  for (const bone of order) skin.addJoint(bones.get(bone)!);
  skin.setSkeleton(bones.get('root')!);
  scene.addChild(bones.get('root')!);
  scene.addChild(out.createNode(name).setMesh(mesh).setSkin(skin));
  await out.transform(weld(), dedup(), prune({ keepLeaves: true }));
  await io.write(`${OUT}/${name}.glb`, out);
  const triangles = [...piles].map(([look, pile]) => `${look} ${pile.index.length / 3}`);
  console.log(name, triangles.join(', '));
}

async function clips() {
  const libraries = {
    1: await io.read(find('quaternius-ual1/x/UAL1_Standard.glb')),
    2: await io.read(find('quaternius-ual2/x/*/Unreal-Godot/UAL2_Standard.glb')),
  };
  const out = new Document();
  const buffer = out.createBuffer();
  const bones = copyBones(out, libraries[1].getRoot().listSkins()[0]!.listJoints());
  out.createScene('clips').addChild(bones.get('root')!);
  for (const [library, from, to] of CLIPS) {
    const source = libraries[library]
      .getRoot()
      .listAnimations()
      .find((a) => a.getName() === from);
    if (!source) throw new Error(`No está la animación ${from}`);
    const animation = out.createAnimation(to);
    for (const channel of source.listChannels()) {
      const bone = channel.getTargetNode()!.getName();
      const path = channel.getTargetPath()!;
      // Bones only turn: just the hips (and the root) move, so any body can wear the clip.
      if (path === 'scale' || (path === 'translation' && !/^(pelvis|root)$/.test(bone))) continue;
      const target = bones.get(bone);
      if (!target) continue;
      const sampler = channel.getSampler()!;
      const copy = (a: Accessor) =>
        out.createAccessor().setType(a.getType()).setArray(a.getArray()!.slice()).setBuffer(buffer);
      const made = out
        .createAnimationSampler()
        .setInput(copy(sampler.getInput()!))
        .setOutput(copy(sampler.getOutput()!))
        .setInterpolation(sampler.getInterpolation());
      animation
        .addSampler(made)
        .addChannel(
          out.createAnimationChannel().setTargetNode(target).setTargetPath(path).setSampler(made),
        );
    }
  }
  await out.transform(resample({ tolerance: 1e-3 }), dedup());
  await io.write(`${OUT}/clips.glb`, out);
  console.log('clips', CLIPS.length);
}

mkdirSync(OUT, { recursive: true });
await Promise.all([
  ...Object.entries(PEOPLE).map(([name, person]) => build(name, person)),
  clips(),
]);
