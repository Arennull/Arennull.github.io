import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import type { Quality } from '../app/settings';
import type { MakeStage, Picture, Stage, StageStats } from '../engine/stage';
import type { Session } from '../game/session';
import { npcAct, travellerAct } from '../world/acting';
import { NPCS } from '../world/level';
import type { Valley } from '../world/valley';
import {
  AMBIENT,
  clock,
  dawn,
  FILL_DIR,
  FILL_POWER,
  installAir,
  makeNoise,
  makeSky,
  MOON_DIR,
  MOON_POWER,
  PALETTE,
} from './air';
import { Buildings, FIRE_HEIGHT, type Lamp } from './buildings';
import { Director, Late } from './camera';
import { Cloak } from './cloak';
import { Beam, Fire } from './fire';
import { Grass } from './grass';
import { loadGround, makeGround } from './ground';
import { Guardian } from './guardian';
import { installKinds } from './kinds';
import { Magic } from './magic';
import { loadModels } from './models';
import { Body, Repertoire } from './people';
import { Plants } from './plants';
import { Post } from './post';
import { loadBough, loadSurfaces } from './surfaces';
import { makeHammer, makeScabbard, makeSword } from './tools';
import { makeWater } from './water';
import { walker } from './wind';

interface Look {
  /** Most points per point of the screen that the letters have, and that the scene has. */
  finest: number;
  detail: number;
  bloom: boolean;
  shadow: number;
  shadowReach: number;
  grass: number;
  thick: number;
  near: number;
  low: number;
  sparks: number;
}
const LOOKS: Record<Quality, Look> = {
  low: {
    finest: 1,
    detail: 0.7,
    bloom: false,
    shadow: 1024,
    shadowReach: 55,
    grass: 24,
    thick: 0.42,
    near: 16,
    low: 45,
    sparks: 0.4,
  },
  normal: {
    finest: 2,
    detail: 1.25,
    bloom: true,
    shadow: 2048,
    shadowReach: 95,
    grass: 46,
    thick: 0.8,
    near: 32,
    low: 85,
    sparks: 1,
  },
  high: {
    finest: 2,
    detail: 2,
    bloom: true,
    shadow: 3072,
    shadowReach: 130,
    grass: 64,
    thick: 1,
    near: 50,
    low: 120,
    sparks: 1.3,
  },
};
/** Lights that really shine, shared out among all the lamps of the valley. */
const LIGHTS = 4;
/** How thick the air is while the beacon is out. */
const MIST = 0.0036;
const MODELS = ['structures', 'nature', 'traveller', 'mara', 'edric', 'sentinel', 'clips'] as const;

/** What exists once everything has been loaded. */
interface World {
  buildings: Buildings;
  plants: Plants;
  grass: Grass;
  me: Body;
  mara: Body;
  edric: Body;
  guardian: Guardian;
  cloak: Cloak;
  sword: THREE.Object3D;
  sheathed: THREE.Object3D;
  hammer: THREE.Object3D;
  magic: Magic;
  hearth: Fire;
  fire: Fire;
  beam: Beam;
}

class Theatre implements Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(52, 1, 0.12, 1100);
  private readonly fog = new THREE.FogExp2(PALETTE.fog, MIST);
  private readonly moon = new SunLight(PALETTE.moon, MOON_POWER);
  private readonly sky: THREE.Mesh;
  private readonly noise = makeNoise();
  private readonly post: Post;
  private readonly lights: THREE.PointLight[];
  private readonly director: Director;
  private readonly late = new Late();
  private world: World | null = null;
  /** What the materials do not let go of by themselves. */
  private pictures: THREE.Texture[] = [];
  private look: Look = LOOKS.normal;
  private size = { width: 1, height: 1, ratio: 1 };
  private readonly off = new AbortController();
  private seen: Session | null = null;
  private readonly here = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    private readonly valley: Valley,
    onLost: () => void,
  ) {
    installAir();
    installKinds();
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        powerPreference: 'high-performance',
      });
    } catch (cause) {
      const error = new Error('WebGL2 is not available', { cause });
      error.name = 'NoWebGL';
      throw error;
    }
    const { renderer, scene, camera } = this;
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        onLost();
      },
      { signal: this.off.signal },
    );
    scene.fog = this.fog;
    scene.add(camera, new THREE.HemisphereLight(PALETTE.above, PALETTE.below, AMBIENT));
    const fill = new THREE.DirectionalLight(PALETTE.fill, FILL_POWER);
    fill.position.copy(FILL_DIR);
    scene.add(fill);
    this.moon.position.copy(MOON_DIR);
    this.moon.castShadow = true;
    this.moon.shadow.bias = -0.0004;
    this.moon.shadow.normalBias = 0.05;
    this.moon.shadow.radius = 2.2;
    this.sky = makeSky(this.noise);
    scene.add(this.moon, this.sky);
    this.lights = Array.from({ length: LIGHTS }, () => new THREE.PointLight(PALETTE.fire, 0, 10));
    scene.add(...this.lights);
    this.post = new Post(renderer, scene, camera, this.noise);
    this.director = new Director(camera, valley);
  }

  async load(report: (share: number) => void): Promise<void> {
    const base = `${import.meta.env.BASE_URL}assets/`;
    const [files, pictures, surfaces, bough] = await Promise.all([
      loadModels(`${base}models/`, MODELS, (share) => report(share * 0.7)),
      loadGround(`${base}textures/ground.webp`),
      loadSurfaces(`${base}textures/`),
      loadBough(`${base}textures/`),
    ]);
    this.pictures = [
      bough,
      ...Object.values(pictures.maps),
      ...Object.values(surfaces).flatMap(({ color, relief }) => [color, relief]),
    ];
    const { scene, noise, valley } = this;
    const { field } = valley;
    // The metals have to reflect something: the very sky of the valley.
    const maker = new THREE.PMREMGenerator(this.renderer);
    const heaven = new THREE.Scene();
    heaven.add(makeSky(noise));
    scene.environment = maker.fromScene(heaven, 0.02, 0.1, 10).texture;
    scene.environmentIntensity = 0.24;
    maker.dispose();

    const buildings = new Buildings(files.structures, field, surfaces, noise);
    report(0.76);
    const plants = new Plants(files.nature, valley.plants, field, noise, surfaces, bough);
    const grass = new Grass(field, noise);
    report(0.8);
    const repertoire = new Repertoire(files.clips);
    const me = new Body(files.traveller, repertoire, surfaces.cloth);
    const mara = new Body(files.mara, repertoire, surfaces.cloth);
    const edric = new Body(files.edric, repertoire, surfaces.cloth);
    const guardian = new Guardian(files.sentinel, repertoire, noise);
    const cloak = new Cloak(me, surfaces.cloth);
    const sword = makeSword();
    const sheathed = makeScabbard();
    const inside = makeSword();
    sheathed.add(inside);
    const hammer = makeHammer();
    hold(me, 'hand_r', sword);
    hold(edric, 'hand_r', hammer);
    me.bone('pelvis').add(sheathed);
    sheathed.position.set(0.17, 0.02, 0.0);
    sheathed.rotation.set(Math.PI + 0.35, 0, 0.1);
    const magic = new Magic(buildings);
    const hearth = new Fire(buildings.hearth, 0.95, 0.85, noise);
    const fire = new Fire(buildings.fire, 2.1, 2.9, noise);
    const beam = new Beam(buildings.fire.clone().add(new THREE.Vector3(0, 0.9, 0)));
    this.world = {
      buildings,
      plants,
      grass,
      me,
      mara,
      edric,
      guardian,
      cloak,
      sword,
      sheathed,
      hammer,
      magic,
      hearth,
      fire,
      beam,
    };
    scene.add(
      makeGround(field, noise, pictures),
      makeWater(noise),
      buildings.group,
      buildings.keystone,
      plants.group,
      grass.group,
      me.root,
      mara.root,
      edric.root,
      guardian.body.root,
      cloak.mesh,
      magic.light.mesh,
      magic.dust.mesh,
      hearth.mesh,
      fire.mesh,
      beam.group,
    );
    report(0.86);
    this.applyLook();
    this.director.title(0, true);
    plants.update(this.camera.position);
    grass.update(this.camera.position, 4000);
    report(0.93);
    await this.post.warm();
    this.rehearse();
    this.draw({ game: null, boom: null, between: 0, dt: 0, time: 0, calm: false, shake: false });
    report(1);
  }

  /** The first picture of each thing is the slow one: better now than while walking. */
  private rehearse() {
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    this.scene.traverse((it) => {
      if (!it.visible) hidden.push(it);
      if (it.frustumCulled) culled.push(it);
      it.visible = true;
      it.frustumCulled = false;
    });
    this.post.render();
    for (const it of hidden) it.visible = false;
    for (const it of culled) it.frustumCulled = true;
  }

  draw(picture: Picture) {
    const { world } = this;
    if (!world) return;
    const { game, dt, time, calm } = picture;
    clock.value = time;
    if (game !== this.seen) {
      this.seen = game;
      world.cloak.reset();
      this.late.forget();
      this.director.forget(game);
    }
    const now = game ? this.late.look(game, picture) : null;
    this.people(world, game, now, time, dt, calm);
    this.director.update(picture, now);
    this.scenery(world, game, time, dt);
    this.shine(world, time, game);
    const eye = this.camera.position;
    world.plants.update(eye);
    world.grass.update(eye, 1.6);
    walker.value.set(now?.me.x ?? 0, now?.me.y ?? -99, now?.me.z ?? 0);
    this.sky.position.copy(eye);
    // With the beacon lit the mist opens.
    this.fog.density = MIST * (1 - 0.42 * dawn.value);
    this.fog.color.setRGB(dawn.value, time % 4096, 0, THREE.LinearSRGBColorSpace);
    const health = game ? game.story.health / 100 : 1;
    this.post.hurt = Math.max(0, 1 - health / 0.4) * 0.8;
    this.renderer.info.reset();
    this.post.render();
  }

  private people(
    world: World,
    game: Session | null,
    now: ReturnType<Late['look']> | null,
    time: number,
    dt: number,
    calm: boolean,
  ) {
    const { me, mara, edric, guardian, cloak, sword, sheathed } = world;
    const { valley } = this;
    const alone = !game || !now;
    me.root.visible = cloak.mesh.visible = !alone && this.director.apart > 0.85;
    for (const [id, body] of [
      ['mara', mara],
      ['edric', edric],
    ] as const) {
      const { x, z } = NPCS[id];
      const yaw = game?.npcYaw[id] ?? NPCS[id].yaw;
      body.put(x, valley.height(x, z), z, yaw);
      body.pose(npcAct(id, game, time), dt);
      body.root.updateMatrixWorld(true);
      const near = now && Math.hypot(now.me.x - x, now.me.z - z) < 5;
      body.watch(near ? this.here.set(now.me.x, now.me.y + 1.6, now.me.z) : null, yaw, dt);
    }
    if (alone) {
      guardian.body.root.visible = false;
      return;
    }
    me.put(now.me.x, now.me.y, now.me.z, now.me.yaw);
    me.pose(travellerAct(game, time), dt);
    me.root.updateMatrixWorld(true);
    const { scene, duel } = game;
    const offer = game.offer();
    const target =
      scene.kind === 'talk'
        ? this.here.set(
            NPCS[scene.npc].x,
            valley.height(NPCS[scene.npc].x, NPCS[scene.npc].z) + 1.6,
            NPCS[scene.npc].z,
          )
        : offer
          ? this.here.set(offer.x, valley.height(offer.x, offer.z) + offer.height, offer.z)
          : null;
    me.watch(target, now.me.yaw, dt);
    sword.visible = Boolean(duel) || scene.kind === 'fallen';
    sheathed.children.at(-1)!.visible = !sword.visible;
    cloak.update(dt, now.me.yaw, now.me.y, calm);
    guardian.update(game, { ...now.foe, y: valley.height(now.foe.x, now.foe.z) }, time, dt);
  }

  private scenery(world: World, game: Session | null, time: number, dt: number) {
    const { buildings, magic, fire, hearth, beam, guardian } = world;
    const { panels, keystone, hearth: chimney } = buildings;
    const ease = 1 - Math.exp(-2.5 * dt);
    const toward = (glow: { value: number }, to: number) =>
      (glow.value += (to - glow.value) * ease);
    const story = game?.story;
    for (const id of ['bridge', 'grove', 'lookout'] as const) {
      const near =
        game && Math.hypot(game.me.x - panels[id].at.x, game.me.z - panels[id].at.z) < 7 ? 0.3 : 0;
      const copying = game?.gesture?.kind === 'rub' && story?.rubbings.at(-1) === id;
      toward(panels[id].glow, copying ? 1.5 : story?.rubbings.includes(id) ? 0.55 : near);
    }
    const lit = story?.stone === 'placed' ? (game?.lit ?? Infinity) : 0;
    toward(panels.beacon.glow, lit > 0.3 ? 1.1 : 0.05);
    toward(panels.stone.glow, story?.stone === 'guarded' ? 0 : 0.9);
    const burning = THREE.MathUtils.smoothstep(lit, 3.2, 5.2);
    fire.power.value = burning;
    fire.mesh.visible = burning > 0.01;
    // It crosses the valley from the hill to the village, and then goes on turning slowly.
    const swept = Number.isFinite(lit) ? Math.max(0, lit - 4.6) : time;
    const yaw = swept < 8 ? 1.9 + swept * 0.2 : 3.5 + (swept - 8) * 0.1;
    beam.update(burning * (lit > 60 ? 0.6 : 1), yaw);
    dawn.value = Math.min(1, THREE.MathUtils.smoothstep(lit, 4, 14));

    keystone.visible = Boolean(game) && (story?.stone === 'free' || story?.stone === 'placed');
    if (keystone.visible && game) {
      if (story?.stone === 'placed')
        keystone.position.set(
          buildings.fire.x,
          buildings.fire.y - FIRE_HEIGHT + 1.075,
          buildings.fire.z + 0.64,
        );
      else {
        const { x, z } = game.stone;
        const rise = Math.min(1, game.settled / 2.2);
        keystone.position.set(
          x,
          this.valley.height(x, z) + 0.12 + rise * 0.55 + Math.sin(time * 1.3) * 0.04,
          z,
        );
      }
      keystone.rotation.y = story?.stone === 'free' ? time * 0.5 : 0;
      keystone.updateMatrixWorld(true);
    }
    const away = this.camera.position.distanceTo(chimney);
    hearth.mesh.visible = away < 45;
    const me = world.me.bone('hand_r').getWorldPosition(new THREE.Vector3());
    const edric = world.hammer.children.at(-1)!.getWorldPosition(new THREE.Vector3());
    magic.update(
      game,
      this.camera.position,
      { me, edric, foe: guardian.marks },
      time,
      dt,
      this.look.sparks,
    );
  }

  /** Gives the real lights to the lamps that matter most from here. */
  private shine(world: World, time: number, game: Session | null) {
    const { buildings, guardian, fire } = world;
    const eye = this.camera.position;
    const extra: Lamp[] = [];
    if (guardian.shining > 0.02)
      extra.push({
        at: guardian.marks[1]!,
        power: guardian.shining * 5,
        reach: 9,
        color: RUNE,
        live: 0,
      });
    if (fire.power.value > 0.01)
      extra.push({
        at: buildings.fire.clone().setY(buildings.fire.y + 2.6),
        power: fire.power.value * 60,
        reach: 40,
        color: FIRE,
        live: 0.6,
      });
    for (const panel of Object.values(buildings.panels)) {
      if (panel === buildings.panels.stone) continue;
      if (panel.glow.value > 0.2)
        extra.push({
          at: panel.at.clone().addScaledVector(panel.front, 0.7),
          power: panel.glow.value * 1.6,
          reach: 5,
          color: RUNE,
          live: 0,
        });
    }
    if (game?.story.stone === 'free')
      extra.push({
        at: buildings.keystone.position.clone().setY(buildings.keystone.position.y + 0.5),
        power: 2.4,
        reach: 6,
        color: RUNE,
        live: 0,
      });
    const lamps = [...buildings.lamps, ...extra]
      .map((lamp) => {
        const gone = Math.max(0, lamp.at.distanceTo(eye) - lamp.reach);
        const seen = 1 - THREE.MathUtils.smoothstep(gone, 34, 52);
        return { lamp, seen, worth: (lamp.power * seen) / (gone + 4) };
      })
      .filter(({ seen }) => seen > 0)
      .sort((a, b) => b.worth - a.worth);
    this.lights.forEach((light, i) => {
      const chosen = lamps[i];
      light.intensity = 0;
      if (!chosen) return;
      const { lamp, seen } = chosen;
      const tremble =
        1 + lamp.live * (Math.sin(time * 11 + i) * 0.07 + Math.sin(time * 5.3) * 0.09);
      light.position.copy(lamp.at);
      light.color.copy(lamp.color);
      light.distance = lamp.reach;
      light.intensity = lamp.power * seen * tremble;
    });
  }

  resize(width: number, height: number, ratio: number) {
    if (width < 1 || height < 1) return;
    this.size = { width, height, ratio };
    const by = Math.min(ratio, this.look.finest);
    const [w, h] = [Math.round(width * by), Math.round(height * by)];
    this.renderer.setSize(w, h, false);
    this.post.resize(w, h, Math.min(1, this.look.detail / by));
    this.camera.aspect = width / height;
    // On a narrow screen the view opens, so the sides are not lost.
    this.camera.fov = width < height ? 66 : 52;
    this.camera.updateProjectionMatrix();
  }

  quality(quality: Quality) {
    this.look = LOOKS[quality];
    this.applyLook();
  }

  private applyLook() {
    const { look, moon, post, world } = this;
    post.glow = look.bloom;
    if (moon.shadow.mapSize.x !== look.shadow) {
      moon.shadow.map?.dispose();
      moon.shadow.map = null;
      moon.shadow.mapSize.set(look.shadow, look.shadow);
    }
    moon.shadow.camera.far = look.shadowReach;
    this.resize(this.size.width, this.size.height, this.size.ratio);
    world?.plants.set({ near: look.near, shadow: look.shadowReach, low: look.low });
    world?.grass.set({ reach: look.grass, thick: look.thick });
  }

  eye() {
    const { x, y, z } = this.camera.position;
    const ahead = this.camera.getWorldDirection(new THREE.Vector3());
    return { x, y, z, yaw: Math.atan2(ahead.x, -ahead.z) };
  }

  stats(): StageStats {
    const { render, memory } = this.renderer.info;
    return {
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
    };
  }

  dispose() {
    this.off.abort();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const material of [o.material].flat() as THREE.Material[]) material.dispose();
    });
    this.world?.cloak.dispose();
    for (const picture of this.pictures) picture.dispose();
    this.scene.environment?.dispose();
    this.noise.dispose();
    this.post.dispose();
    this.moon.dispose();
    this.renderer.dispose();
  }
}

const RUNE = new THREE.Color(PALETTE.rune);
const FIRE = new THREE.Color(PALETTE.fire);

/** Puts something in a fist. The bones of the hand point to the fingers. */
function hold(body: Body, bone: string, thing: THREE.Object3D) {
  thing.position.set(0, 0.09, 0.03);
  thing.rotation.set(Math.PI / 2, 0, 0);
  body.bone(bone).add(thing);
}

export const makeStage: MakeStage = (canvas, valley, onLost) => new Theatre(canvas, valley, onLost);
