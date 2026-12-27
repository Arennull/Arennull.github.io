import { talkWith } from '../../content/dialogue';
import { LOOKS, SENTINEL_TEXT } from '../../content/world';
import type { L10n, Vec3 } from '../lib/types';
import {
  ALTAR,
  NPCS,
  SENTINEL,
  surfaceAt,
  THINGS,
  WAKE,
  zoneAt,
  type Surface,
  type Thing,
  type Zone,
} from '../world/level';
import { onBridge, START } from '../world/terrain';
import { face, PACE, walk, type Footing, type Walker } from '../world/walker';
import {
  begin,
  offered,
  nodeOf,
  proceed,
  type Choice,
  type Line,
  type Talk,
  type TalkState,
} from './dialogue';
import { canMove, fall, heading, newDuel, step, TIMING, type Duel, type DuelEvent } from './duel';
import {
  advance,
  isTheName,
  knowsName,
  newStory,
  type NpcId,
  type RubbingId,
  type Story,
  type StoryEvent,
} from './story';

/** What the traveller wants this instant, whatever it was pressed on. */
export interface Intent {
  /** Where to, seen from the camera: right and forwards, from -1 to 1. */
  x: number;
  y: number;
  run: boolean;
  stroll: boolean;
  block: boolean;
  attack: boolean;
  dodge: boolean;
  interact: boolean;
  eat: boolean;
}
export const IDLE: Intent = {
  x: 0,
  y: 0,
  run: false,
  stroll: false,
  block: false,
  attack: false,
  dodge: false,
  interact: false,
  eat: false,
};

export type Gesture = 'rub' | 'take' | 'place' | 'eat' | 'wake';
const GESTURES: Record<Gesture, number> = { rub: 2.2, take: 0.9, place: 1.6, eat: 1.3, wake: 1.8 };

/** What stops the walk and asks for attention. */
export type Scene =
  | { kind: 'walk' }
  | { kind: 'talk'; npc: NpcId; talk: Talk; state: TalkState }
  | { kind: 'read'; lines: readonly L10n[]; line: number; then: After }
  | { kind: 'encounter'; line: number }
  | { kind: 'naming'; said: readonly RubbingId[]; order: readonly RubbingId[] }
  | { kind: 'ritual'; time: number }
  | { kind: 'fallen'; time: number };
type After = 'walk' | 'naming' | 'duel';

export type EncounterChoice = 'name' | 'force' | 'leave';

/** Something that has just happened, for whoever draws it or sounds it. */
export type Cue =
  | { type: 'step'; surface: Surface; run: boolean }
  | { type: 'duel'; event: DuelEvent }
  | { type: 'story'; event: StoryEvent }
  | { type: 'gesture'; gesture: Gesture }
  | { type: 'place'; zone: Zone }
  | { type: 'edge' }
  | { type: 'line' }
  | { type: 'glyph'; right: boolean }
  | { type: 'named' }
  | { type: 'beacon' }
  | { type: 'woke' };

export const RITUAL_SECONDS = 13;
const STRIDE = { walk: 0.78, jog: 1.32, run: 1.75 };

export interface Start {
  story: Story;
  position: Vec3 | null;
  yaw: number;
  played: number;
}
export const freshStart = (): Start => ({
  story: newStory(),
  position: null,
  yaw: -0.35,
  played: 0,
});

/**
 * The game itself, one sixtieth of a second at a time. It knows nothing of screens,
 * sounds nor buttons: it takes wishes and leaves a state and a list of cues.
 */
export class Session {
  story: Story;
  scene: Scene = { kind: 'walk' };
  duel: Duel | null = null;
  readonly me: Walker;
  /** Where the sentinel is when there is no fight. */
  readonly foe = { x: SENTINEL.x as number, z: SENTINEL.z as number, yaw: SENTINEL.yaw as number };
  /** Seconds since he knelt or fell; Infinity when it was in another sitting. */
  settled: number;
  gesture: { kind: Gesture; time: number } | null = null;
  readonly npcYaw: Record<NpcId, number> = { mara: NPCS.mara.yaw, edric: NPCS.edric.yaw };
  zone: Zone;
  played: number;
  /** Seconds since the beacon was lit; Infinity when it was in another sitting. */
  lit: number;
  /** Steps given so far, with the part of the one under way: the legs follow it. */
  gait = 0;
  private readonly seen = new Set<Zone>();
  private edgeAt = -10;
  private cues: Cue[] = [];

  constructor(
    private readonly on: Footing,
    from: Start = freshStart(),
  ) {
    this.story = this.beforeDuel = from.story;
    this.played = from.played;
    const [x, z] = from.position ? [from.position[0], from.position[2]] : START;
    this.me = { x, y: on.height(x, z), z, yaw: from.yaw, vx: 0, vz: 0 };
    this.zone = zoneAt(x, z);
    this.settled = from.story.sentinel === 'asleep' ? 0 : Infinity;
    this.lit = from.story.stone === 'placed' ? Infinity : 0;
    if (from.position) this.seen.add(this.zone);
  }

  /** Everything that happened since the last time it was asked. */
  takeCues(): Cue[] {
    const cues = this.cues;
    this.cues = [];
    return cues;
  }

  /** What to keep, at any moment. A fight half way counts as not begun. */
  record(): Start & { position: Vec3 } {
    const { me, story, played } = this;
    const fighting = this.duel && story.sentinel === 'asleep';
    return {
      story: fighting ? this.beforeDuel : story,
      position: [me.x, me.y, me.z],
      yaw: me.yaw,
      played,
    };
  }
  private beforeDuel: Story;

  /** Where the stone lies once he lets go of it. */
  get stone(): { x: number; z: number } {
    const foe = this.duel?.foe ?? this.foe;
    return { x: foe.x + Math.sin(foe.yaw) * 1.15, z: foe.z - Math.cos(foe.yaw) * 1.15 };
  }

  private tell(event: StoryEvent) {
    const next = advance(this.story, event);
    if (next === this.story) return;
    this.story = next;
    this.cues.push({ type: 'story', event });
  }

  private act(kind: Gesture) {
    this.gesture = { kind, time: 0 };
    this.me.vx = this.me.vz = 0;
    this.cues.push({ type: 'gesture', gesture: kind });
  }

  /** What the traveller could do here, if anything. */
  offer(): Thing | null {
    if (this.scene.kind !== 'walk' || this.duel || this.gesture) return null;
    const { story, me } = this;
    let best: Thing | null = null;
    let score = Infinity;
    for (const thing of this.things()) {
      const [dx, dz] = [thing.x - me.x, thing.z - me.z];
      const far = Math.hypot(dx, dz);
      if (far > thing.reach) continue;
      if (thing.kind === 'loaf' && story.loaves.includes(thing.id)) continue;
      if (thing.kind === 'rub' && story.rubbings.includes(thing.id)) continue;
      // What is ahead comes before what is behind.
      const turned = Math.abs(
        Math.atan2(Math.sin(heading(dx, dz) - me.yaw), Math.cos(heading(dx, dz) - me.yaw)),
      );
      if (far > 1 && turned > 1.9) continue;
      const value = far + turned * 0.6;
      if (value < score) [best, score] = [thing, value];
    }
    return best;
  }

  private things(): Thing[] {
    const { stone, sentinel } = this.story;
    const out = [...THINGS];
    if (sentinel === 'asleep')
      out.push({ kind: 'sentinel', x: this.foe.x, z: this.foe.z, reach: 3.2, height: 2.5 });
    if (stone === 'free' && this.settled > 2.5)
      out.push({ kind: 'stone', ...this.stone, reach: 2.4, height: 1.1 });
    if (stone === 'carried')
      out.push({ kind: 'altar', x: ALTAR[0], z: ALTAR[1], reach: 2.6, height: 1.7 });
    return out;
  }

  private use(thing: Thing) {
    const { story } = this;
    this.me.vx = this.me.vz = 0;
    switch (thing.kind) {
      case 'talk': {
        const talk = talkWith(thing.id, story);
        this.scene = { kind: 'talk', npc: thing.id, talk, state: begin(talk, story) };
        this.cues.push({ type: 'line' });
        break;
      }
      case 'rub':
        this.act('rub');
        this.tell({ type: 'rubbed', id: thing.id });
        break;
      case 'loaf':
        this.act('take');
        this.tell({ type: 'loaf_taken', id: thing.id });
        break;
      case 'look':
        this.read(LOOKS[thing.id], 'walk');
        break;
      case 'sentinel':
        this.scene = { kind: 'encounter', line: 0 };
        this.cues.push({ type: 'line' });
        break;
      case 'stone':
        this.act('take');
        this.tell({ type: 'stone_taken' });
        break;
      case 'altar':
        this.act('place');
        this.tell({ type: 'stone_placed' });
        break;
    }
    this.lookAt = { x: thing.x, z: thing.z };
  }
  private lookAt: { x: number; z: number } | null = null;

  private read(lines: readonly L10n[], then: After) {
    this.scene = { kind: 'read', lines, line: 0, then };
    this.cues.push({ type: 'line' });
  }

  /** The words now on screen, and the answers there are. */
  words(): { line: Line | null; text: L10n | null; choices: readonly Choice[] } {
    const { scene } = this;
    if (scene.kind === 'talk') {
      const line = nodeOf(scene.talk, scene.state).lines[scene.state.line] ?? null;
      return { line, text: line?.text ?? null, choices: offered(scene.talk, scene.state) };
    }
    if (scene.kind === 'read')
      return { line: null, text: scene.lines[scene.line] ?? null, choices: [] };
    if (scene.kind === 'encounter')
      return { line: null, text: this.encounterLines()[scene.line] ?? null, choices: [] };
    return { line: null, text: null, choices: [] };
  }

  private encounterLines(): readonly L10n[] {
    if (knowsName(this.story)) return SENTINEL_TEXT.ready;
    return this.story.met.includes('edric') ? SENTINEL_TEXT.known : SENTINEL_TEXT.unknown;
  }

  /** What can be done before the sentinel, once everything has been read. */
  encounterChoices(): readonly EncounterChoice[] {
    if (this.scene.kind !== 'encounter' || this.scene.line < this.encounterLines().length - 1)
      return [];
    return knowsName(this.story) ? ['name', 'force', 'leave'] : ['force', 'leave'];
  }

  /** Goes on with what is being said. `answer` is the chosen one, when there are any. */
  next(answer?: number) {
    const { scene } = this;
    if (scene.kind === 'talk') {
      const { state, events } = proceed(scene.talk, scene.state, answer);
      for (const event of events) this.tell(event);
      if (state === scene.state) return;
      this.scene = state ? { ...scene, state } : { kind: 'walk' };
      if (state) this.cues.push({ type: 'line' });
    } else if (scene.kind === 'read') {
      if (scene.line < scene.lines.length - 1) {
        this.scene = { ...scene, line: scene.line + 1 };
        this.cues.push({ type: 'line' });
      } else if (scene.then === 'naming') this.startNaming();
      else if (scene.then === 'duel') this.startDuel();
      else this.scene = { kind: 'walk' };
    } else if (scene.kind === 'encounter' && this.encounterChoices().length === 0) {
      this.scene = { ...scene, line: scene.line + 1 };
      this.cues.push({ type: 'line' });
    }
  }

  decide(choice: EncounterChoice) {
    if (!this.encounterChoices().includes(choice)) return;
    if (choice === 'name') this.startNaming();
    else if (choice === 'force') this.startDuel();
    else this.scene = { kind: 'walk' };
  }

  /** Leaves a conversation half way. What it had not brought yet stays unsaid. */
  leave() {
    if (
      this.scene.kind === 'talk' ||
      this.scene.kind === 'encounter' ||
      this.scene.kind === 'naming'
    )
      this.scene = { kind: 'walk' };
    else if (this.scene.kind === 'read' && this.scene.then === 'walk')
      this.scene = { kind: 'walk' };
  }

  private missed = 0;
  private startNaming() {
    // Never already in the right order.
    this.scene = { kind: 'naming', said: [], order: ['lookout', 'bridge', 'grove'] };
  }

  /** Says one part of the name. */
  say(id: RubbingId) {
    if (this.scene.kind !== 'naming' || this.scene.said.includes(id)) return;
    const said = [...this.scene.said, id];
    if (said.length < 3) {
      this.scene = { ...this.scene, said };
      this.cues.push({ type: 'glyph', right: true });
      return;
    }
    if (isTheName(said)) {
      this.missed = 0;
      this.settled = 0;
      this.tell({ type: 'sentinel_settled', fate: 'named' });
      this.cues.push({ type: 'named' });
      this.read(SENTINEL_TEXT.named, 'walk');
      return;
    }
    this.missed++;
    this.cues.push({ type: 'glyph', right: false });
    if (this.missed < 2) this.read(SENTINEL_TEXT.flicker, 'naming');
    else this.read(SENTINEL_TEXT.wakes, 'duel');
  }

  private startDuel() {
    this.missed = 0;
    this.lookAt = null;
    this.beforeDuel = this.story;
    this.scene = { kind: 'walk' };
    this.duel = newDuel([this.foe.x, this.foe.z], this.foe.yaw, SENTINEL.radius);
  }

  private endDuel() {
    this.duel = null;
    [this.foe.x, this.foe.z, this.foe.yaw] = [SENTINEL.x, SENTINEL.z, SENTINEL.yaw];
  }

  tick(intent: Intent, cameraYaw: number, dt: number) {
    this.played += dt;
    if (this.story.sentinel !== 'asleep') this.settled += dt;
    if (this.story.stone === 'placed') this.lit += dt;
    const { scene } = this;
    for (const npc of ['mara', 'edric'] as const) {
      const talking = scene.kind === 'talk' && scene.npc === npc;
      const to = talking
        ? heading(this.me.x - NPCS[npc].x, this.me.z - NPCS[npc].z)
        : NPCS[npc].yaw;
      const body = { yaw: this.npcYaw[npc] };
      face(body, to, 5, dt);
      this.npcYaw[npc] = body.yaw;
    }
    if (scene.kind === 'ritual') {
      const time = scene.time + dt;
      this.scene = time >= RITUAL_SECONDS ? { kind: 'walk' } : { kind: 'ritual', time };
      return;
    }
    if (scene.kind === 'fallen') {
      const time = scene.time + dt;
      if (time < 3.2) this.scene = { kind: 'fallen', time };
      else this.wake();
      return;
    }
    if (this.gesture) return this.gesturing(this.gesture, dt);
    if (scene.kind !== 'walk') {
      if (this.lookAt)
        face(this.me, heading(this.lookAt.x - this.me.x, this.lookAt.z - this.me.z), 7, dt);
      walk(this.me, { x: 0, z: 0 }, dt, this.on);
      return;
    }
    if (
      intent.eat &&
      this.story.bread > 0 &&
      this.story.health < 100 &&
      (!this.duel || this.duel.me.stance === 'ready')
    ) {
      this.lookAt = null;
      this.act('eat');
      return;
    }
    if (intent.interact && !this.duel) {
      const thing = this.offer();
      if (thing) return this.use(thing);
    }
    this.move(intent, cameraYaw, dt);
    if (this.duel) this.fight(this.duel, intent, dt);
    const zone = zoneAt(this.me.x, this.me.z);
    if (zone !== this.zone) {
      this.zone = zone;
      if (!this.seen.has(zone)) this.cues.push({ type: 'place', zone });
      this.seen.add(zone);
    }
  }

  private gesturing(gesture: { kind: Gesture; time: number }, dt: number) {
    gesture.time += dt;
    if (this.lookAt)
      face(this.me, heading(this.lookAt.x - this.me.x, this.lookAt.z - this.me.z), 7, dt);
    // The sentinel does not wait for anyone to finish their bread.
    if (this.duel) this.fight(this.duel, IDLE, dt);
    if (gesture.time < GESTURES[gesture.kind]) return;
    if (this.gesture !== gesture) return;
    this.gesture = null;
    this.lookAt = null;
    if (gesture.kind === 'eat') this.tell({ type: 'loaf_eaten' });
    if (gesture.kind === 'place') {
      this.scene = { kind: 'ritual', time: 0 };
      this.lit = 0;
      this.cues.push({ type: 'beacon' });
    }
  }

  private move(intent: Intent, cameraYaw: number, dt: number) {
    const push = Math.min(1, Math.hypot(intent.x, intent.y));
    const stance = this.duel?.me.stance ?? 'ready';
    let speed: number =
      push < 0.05
        ? 0
        : intent.stroll || push < 0.55
          ? PACE.walk
          : intent.run
            ? PACE.sprint
            : PACE.jog;
    if (stance === 'block') speed = Math.min(speed, 1.5);
    const way = cameraYaw + Math.atan2(intent.x, intent.y);
    let [x, z] = [Math.sin(way) * speed, -Math.cos(way) * speed];
    if (this.duel && stance === 'dodge') {
      // A roll goes where it was aimed when it began.
      const quick = 6.4 * Math.max(0.25, 1 - this.duel.me.time / TIMING.dodge);
      [x, z] = [Math.sin(this.rollTo) * quick, -Math.cos(this.rollTo) * quick];
      [this.me.vx, this.me.vz] = [x, z];
    } else if (this.duel && !canMove(this.duel.me)) {
      [x, z] = [0, 0];
    }
    const before = { x: this.me.x, z: this.me.z };
    if (walk(this.me, { x, z }, dt, this.on) && this.played - this.edgeAt > 8) {
      this.edgeAt = this.played;
      this.cues.push({ type: 'edge' });
    }
    const gone = Math.hypot(this.me.x - before.x, this.me.z - before.z);
    const pace = gone / dt;
    const length = pace > 4.6 ? STRIDE.run : pace > 2.4 ? STRIDE.jog : STRIDE.walk;
    const step = Math.floor(this.gait);
    if (stance !== 'dodge') this.gait += gone / length;
    if (Math.floor(this.gait) > step) {
      const [px, pz] = [this.me.x, this.me.z];
      const surface = surfaceAt(px, pz, this.on.height(px, pz), onBridge(px, pz));
      this.cues.push({ type: 'step', surface, run: pace > 2.4 });
    }
  }
  private rollTo = 0;

  private fight(duel: Duel, intent: Intent, dt: number) {
    const { me } = this;
    const toFoe = heading(duel.foe.x - me.x, duel.foe.z - me.z);
    const near = Math.hypot(duel.foe.x - me.x, duel.foe.z - me.z);
    const { stance } = duel.me;
    // Blades and shields look for him by themselves.
    if (duel.foe.mood !== 'fallen' && (stance === 'attack' || stance === 'block') && near < 7)
      face(me, toFoe, 14, dt);
    const before = stance;
    const events = step(
      duel,
      {
        x: me.x,
        z: me.z,
        yaw: me.yaw,
        attack: intent.attack,
        block: intent.block,
        dodge: intent.dodge,
      },
      dt,
    );
    if (duel.me.stance === 'dodge' && before !== 'dodge') {
      const moving = Math.hypot(me.vx, me.vz) > 0.5;
      this.rollTo = moving ? heading(me.vx, me.vz) : toFoe + Math.PI;
    }
    for (const event of events) {
      this.cues.push({ type: 'duel', event });
      if (event.type === 'hurt' || event.type === 'blocked') {
        this.gesture = null;
        this.tell({ type: 'hurt', amount: event.amount });
      }
      if (event.type === 'foe_down') {
        this.settled = 0;
        [this.foe.x, this.foe.z, this.foe.yaw] = [duel.foe.x, duel.foe.z, duel.foe.yaw];
        this.lookAt = { x: duel.foe.x, z: duel.foe.z };
        this.tell({ type: 'sentinel_settled', fate: 'broken' });
      }
    }
    if (duel.foe.mood === 'fallen') {
      if (duel.foe.time > 2.6) {
        this.duel = null;
        this.read(SENTINEL_TEXT.broken, 'walk');
      }
      return;
    }
    if (this.story.health <= 0) {
      this.cues.push({ type: 'duel', event: fall(duel) });
      this.scene = { kind: 'fallen', time: 0 };
      return;
    }
    // He guards the place, not the valley.
    if (Math.hypot(me.x - SENTINEL.x, me.z - SENTINEL.z) > 21) this.endDuel();
  }

  private wake() {
    this.endDuel();
    this.tell({ type: 'rested' });
    Object.assign(this.me, { x: WAKE.x, z: WAKE.z, yaw: WAKE.yaw, vx: 0, vz: 0 });
    this.me.y = this.on.height(WAKE.x, WAKE.z);
    this.zone = zoneAt(WAKE.x, WAKE.z);
    this.act('wake');
    this.cues.push({ type: 'woke' });
    this.read(SENTINEL_TEXT.fell, 'walk');
  }
}
