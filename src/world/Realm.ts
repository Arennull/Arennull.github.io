import * as THREE from 'three';
import { AsciiRenderer } from '../engine/AsciiRenderer';
import { loadFont } from '../engine/glyphs';
import type { Hero } from '../game/hero';
import { PLACES, TRIALS, type PlaceId, type TrialId } from '../game/places';
import { BOWL } from './builder';
import {
  Bolts,
  Echo,
  drawBeam,
  drawEyes,
  drawPasser,
  drawPerson,
  drawSky,
  type EchoId,
  type Person,
  type Sky,
} from './cast';
import { Dragon, type Pose } from './dragon';
import { Sparks, drawFlame } from './flames';
import type { Act } from './knight';
import { ANVIL, BRAZIERS, CHIMNEY } from './landmarks';
import { Lettering } from './lettering';
import { facing, shotOf } from './shots';
import { FAR, createLight, type Light } from './surface';
import { BEACON, CHAIN, SITES, footing, ground, smoothstep, type Spot } from './terrain';
import { buildValley } from './valley';
import { View } from './View';
import { Wanderer } from './wanderer';

/** What the picture is showing. */
export type Scene =
  | { kind: 'title' }
  /** The knight up close, while the visitor decides who it is. */
  | { kind: 'hero' }
  /** The tale of how the fires went out, one line at a time. */
  | { kind: 'prologue'; beat: number }
  | { kind: 'walk' }
  /** Close to the traveller, to hear the ember. */
  | { kind: 'close' }
  | { kind: 'place'; id: PlaceId }
  /** A fire has just been lit, and a far peak answers it. */
  | { kind: 'answer'; id: TrialId }
  | { kind: 'boss'; rear: boolean }
  /** The great beacon burns and the day comes. */
  | { kind: 'dawn' }
  | { kind: 'epilogue' };

export interface RealmState {
  /** The place the traveller has reached, if any. */
  near: PlaceId | null;
  /** The place the story leads to: steps left, and which way it lies on the screen, in eighths. */
  goal: { metres: number; turn: number } | null;
}

export interface RealmOptions {
  title: string;
  reducedMotion: boolean;
  lowPower: boolean;
  onState: (state: RealmState) => void;
}

/** How much of the picture the page covers, 0–1 from the right and from below. */
export interface Inset {
  right: number;
  bottom: number;
}

const REACH = 7.5;
const CAMERA_DISTANCE = 9;
const PITCH = { rest: 0.34, min: 0.12, max: 1 };
const RING_SPEED = 48;
const HOPE_SECONDS = 7;
/** When the first far beacon answers at the end, and how long between one and the next. */
const ANSWER = { first: 2.2, gap: 1.5 };
/** How long the camera stays on the fire that has just been lit before it looks at the peak. */
const KINDLE_SECONDS = 2.6;
/** The prologue line in which the fires go out, and seconds between one and the next. */
const DARKENING = { beat: 4, first: 0.5, gap: 0.75 };
const TRAVEL_SECONDS = 0.45;
/** Seconds between two frames on small machines, which draw half of them. */
const LOW_POWER_FRAME = 1 / 31;
const MAX_FRAME = 0.05;
/** If frames take longer than this on average, letters grow so there are fewer. */
const SLOW_FRAME = 0.026;
const COARSER = [1, 1.25, 1.5];
/** Bigger letters have to shorten frames by this much within the trial, or they go back. */
const TRIAL = { seconds: 4, gain: 0.9 };
/** The moment the world stands still in for those who ask for no motion. */
const FROZEN = 2;

const KEYS: Record<string, Spot> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const DRAG_START = 6;
/** While choosing, the knight stands with the great beacon behind, a little turned to one side. */
const POSING = { yaw: Math.PI / 4, turn: 0.42, distance: 5.4, letters: 0.72 };
/** Next to the great beacon and facing north, where the dragon comes from. */
const DUEL = { x: BEACON[0] + 5.5, z: BEACON[1] + 5, heading: 0 };
const DUST: [number, number, number] = [0.62, 0.55, 0.42];

type Point = readonly [number, number, number];

const over = ([x, z]: Spot, height: number): Point => [x, ground(x, z) + height, z];

const BEACON_FIRE = over(BEACON, BOWL);
const FAR_FIRES = CHAIN.map(([x, y, z]): Point => [x, y + BOWL * 1.5, z]);

/** Who lives where: they stand to one side, so the traveller never hides them. */
const PEOPLE: { who: Person; at: Spot; only?: 'won' | 'epilogue' }[] = [
  { who: 'oswin', at: [-29.5, 42.5] },
  { who: 'ilse', at: [-55.5, -86.5] },
  { who: 'dorn', at: [59, 38.5] },
  { who: 'bruna', at: [-57.4, 98.6] },
  { who: 'whelp', at: [37.4, 86.5], only: 'won' },
  { who: 'oswin', at: [42, 86.5], only: 'epilogue' },
];

const ECHO_AT = over([-63.2, -17.5], 8.5);
const SKY_AT = over([-52, -90], 13.5);

/** The living picture: the valley, who walks it and what burns in it. */
export class Realm {
  private readonly renderer: AsciiRenderer;
  private readonly view = new View();
  private readonly light: Light = createLight();
  private readonly valley: ReturnType<typeof buildValley>;
  private readonly wanderer = new Wanderer();
  private readonly sparks: Sparks;
  private readonly smoke: Sparks;
  private readonly dust = new Sparks(40, DUST);
  private readonly dragon: Dragon;
  private readonly lettering: Lettering;
  private readonly echo = new Echo();
  private readonly bolts = new Bolts();
  private readonly keys = new Set<string>();
  private readonly observer: ResizeObserver;
  private readonly abort = new AbortController();

  private scene: Scene = { kind: 'title' };
  private state: RealmState = { near: null, goal: null };
  private frame = 0;
  private last = 0;
  private time = 0;
  private sceneSince = 0;
  private leftTitle = false;
  private fires: readonly TrialId[] = [];
  /** When each fire was lit, for those lit while watching. */
  private readonly litSince = new Map<TrialId, number>();
  private won = false;
  private goal: PlaceId | null = null;
  /** Follows the light the story asks for: see `uHope`. */
  private hope = 0;
  private wantedHope = 0;
  private yaw = Math.PI / 4;
  private pitch = PITCH.rest;
  private coarse = 0;
  private pace = 0;
  private trial: { pace: number; since: number } | null = null;
  private paceSettled = false;
  private cut = true;
  private drag: { x: number; y: number; moved: boolean; id: number } | null = null;
  private inset: Inset = { right: 0, bottom: 0 };
  private readonly lean: Inset = { right: 0, bottom: 0 };
  /** A trip in the dark: where to, and since when. */
  private trip: { id: PlaceId; since: number; moved: boolean; arrive: () => void } | null = null;
  private shake = 0;
  /** How far the visitor has turned the knight round to look at it. */
  private spin = 0;
  /** Where the knight was before going to change its looks. */
  private left: { x: number; z: number; heading: number } | null = null;

  private pending: { at: number; then: () => void }[] = [];

  // What the trials move.
  private sky: Sky | null = null;
  private tilt = { wanted: 0, now: 0, speed: 0 };
  private rise = { wanted: 0, now: 0 };
  private heat = 0;
  private pose: Pose = { breath: 0, wound: 0, heart: 0, undone: 0, struck: 0 };
  private wanted = { wound: 0, heart: 0, undone: 0 };
  private roarSince = -99;
  /** How far it has reared up, showing its chest. */
  private rearing = 0;

  static async create(host: HTMLElement, options: RealmOptions): Promise<Realm> {
    // The letters are measured from the typeface: it has to be there first.
    await loadFont();
    return new Realm(host, options);
  }

  private readonly canvas = document.createElement('canvas');

  private constructor(
    private readonly host: HTMLElement,
    private readonly options: RealmOptions,
  ) {
    this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = new AsciiRenderer(this.canvas);
    host.append(this.canvas);
    this.valley = buildValley(this.light, options.lowPower);
    this.sparks = new Sparks(options.lowPower ? 90 : 260);
    this.smoke = new Sparks(options.lowPower ? 16 : 40);
    this.dragon = new Dragon(this.renderer.lineTable);
    this.lettering = new Lettering(options.title, this.renderer.inkTable);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.watchDensity();
    this.listen();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Where the traveller is, for the map. */
  get position(): { x: number; z: number; heading: number } {
    return { x: this.wanderer.x, z: this.wanderer.z, heading: this.wanderer.heading };
  }

  setScene(scene: Scene) {
    const before = this.scene;
    this.scene = scene;
    const same =
      before.kind === scene.kind &&
      (scene.kind !== 'place' || (before.kind === 'place' && before.id === scene.id));
    if (same && scene.kind !== 'prologue') return;
    this.sceneSince = this.time;
    if ((before.kind === 'hero') !== (scene.kind === 'hero')) {
      this.resize();
      // Other letters, other cost: what was measured before no longer counts.
      this.trial = null;
      this.pace = 0;
    }
    this.leftTitle = before.kind === 'title';
    // Entering a place while travelling leaves the journey there.
    this.trip = null;
    this.pending = [];
    this.keys.clear();
    this.wanderer.halt();
    if (scene.kind === 'answer') this.litSince.set(scene.id, this.time);
    // Every journey starts at the same bend of the road, also the second one.
    if (scene.kind === 'prologue' || scene.kind === 'hero') {
      const { x, z, heading } = this.wanderer;
      this.left = scene.kind === 'hero' ? { x, z, heading } : null;
      this.wanderer.reset();
      this.valley.knight.cut();
      this.spin = 0;
    }
    if (before.kind === 'hero' && scene.kind === 'walk' && this.left) {
      Object.assign(this.wanderer, this.left);
      this.valley.knight.cut();
    }
    if (before.kind === 'boss' && scene.kind === 'walk') this.stand('summit');
    // Whatever the way in, the knight faces what is there.
    if (scene.kind === 'place') this.wanderer.heading = facing(scene.id);
    if (scene.kind === 'boss') {
      this.dragon.sweep();
      this.pose = { breath: 0, wound: 0, heart: 0, undone: 0, struck: 0 };
      this.wanted = { wound: 0, heart: 0, undone: 0 };
    }
    // From one end of the valley to the other the camera cuts, or it would cross the mountains.
    if (scene.kind === 'boss' || scene.kind === 'dawn') {
      this.stand('summit');
      Object.assign(this.wanderer, DUEL);
    }
    if (scene.kind === 'epilogue') this.stand('hall');
    if (scene.kind === 'dawn' || before.kind === 'answer') this.valley.knight.act('raise');
    const far = ['title', 'hero', 'prologue', 'boss', 'dawn', 'epilogue'];
    const leap = far.includes(scene.kind) !== far.includes(before.kind) || scene.kind === 'boss';
    if (this.options.reducedMotion || leap) this.cut = true;
    if (scene.kind === 'walk' && far.includes(before.kind)) this.lookAhead();
  }

  /** What the story has lit so far. */
  setProgress(fires: readonly TrialId[], won: boolean, hope: number) {
    this.fires = fires;
    this.won = won;
    this.wantedHope = hope;
  }

  /** Puts on the knight what the visitor has picked. */
  dress(hero: Hero, level: number) {
    this.valley.knight.dress(hero, level);
  }

  /** Turns the knight round, in radians. */
  turn(by: number) {
    this.spin += by;
  }

  act(kind: Act) {
    this.valley.knight.act(kind);
  }

  /** Where the thread of light falls. */
  setGoal(goal: PlaceId | null) {
    this.goal = goal;
  }

  setInset(inset: Inset) {
    this.inset = inset;
  }

  walkTo(id: PlaceId) {
    this.wanderer.goTo(SITES[id].stop);
  }

  /** Closes its eyes here and opens them there. */
  travel(id: PlaceId, arrive: () => void) {
    if (this.options.reducedMotion) {
      this.stand(id);
      arrive();
      return;
    }
    this.trip = { id, since: this.time, moved: false, arrive };
  }

  showEcho(id: EchoId | null) {
    this.echo.show(id);
  }

  /** Burns two words together; `power` and `clarity` go from 0 to 1. */
  cast(power: number, clarity: number, land: () => void) {
    const strike = () => {
      this.echo.hit(clarity);
      this.burst(ECHO_AT, 10 + power * 70, 0.8 + power * 1.6);
      this.shake = Math.max(this.shake, power * 0.5);
      land();
    };
    if (this.options.reducedMotion) return strike();
    this.act('cast');
    // The words leave from the weapon, once it points at the echo.
    this.after(0.32, () => {
      const { x, y, z } = this.valley.knight.tip;
      this.bolts.cast([x, y, z], ECHO_AT, power, strike);
    });
  }

  showSky(sky: Sky | null) {
    this.sky = sky;
  }

  /** Which way the scales lean, from -1 to 1. */
  weigh(tilt: number) {
    this.tilt.wanted = tilt;
  }

  /** How much of Seven has got up, from 0 to 1. A blow makes the ground shake. */
  raise(height: number, blow = false) {
    this.rise.wanted = height;
    if (!blow) return;
    this.shake = 1;
    this.burst(over(SITES.golems.at, 2), 60, 1.4);
  }

  /** How hot the metal is, from 0 to 1. */
  setHeat(heat: number) {
    this.heat = heat;
  }

  /** The hammer falls. */
  strike(power: number) {
    this.act('swing');
    this.burst(ANVIL, 20 + power * 90, 0.9 + power * 1.5);
    this.shake = Math.max(this.shake, 0.2 + power * 0.5);
  }

  /** The dragon loses a lie, or gains a heart. */
  wound(change: Partial<{ wound: number; heart: number; undone: number }>, blow = false) {
    Object.assign(this.wanted, change);
    if (blow) {
      this.pose.struck = 1;
      this.act('swing');
      this.shake = 0.5;
    }
    if (this.options.reducedMotion) Object.assign(this.pose, change, { struck: 0 });
  }

  /** It breathes its words out. */
  roar() {
    this.roarSince = this.time;
    this.act('brace');
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.observer.disconnect();
    this.valley.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  /** Does something in a moment, unless the scene has changed by then. */
  private after(seconds: number, then: () => void) {
    this.pending.push({ at: this.time + seconds, then });
  }

  /** A blow throws sparks, unless the visitor asked for calm. */
  private burst(at: readonly [number, number, number], rate: number, speed: number) {
    if (!this.options.reducedMotion) this.sparks.feed(...at, rate, 1, speed);
  }

  /** Puts the traveller in front of a place. */
  private stand(id: PlaceId) {
    const [x, z] = SITES[id].stop;
    Object.assign(this.wanderer, { x, z, heading: facing(id) });
    this.wanderer.halt();
    this.valley.knight.cut();
    this.yaw = facing(id);
    this.pitch = PITCH.rest;
    this.cut = true;
  }

  private lookAhead() {
    this.yaw = this.wanderer.heading;
    this.pitch = PITCH.rest;
  }

  private publish() {
    const { wanderer, state } = this;
    const walking = this.scene.kind === 'walk';
    const near = walking
      ? (PLACES.find((id) => {
          const { stop } = SITES[id];
          return Math.hypot(wanderer.x - stop[0], wanderer.z - stop[1]) < REACH;
        }) ?? null)
      : state.near;
    let goal: RealmState['goal'] = null;
    if (walking && this.goal) {
      const { stop } = SITES[this.goal];
      const [dx, dz] = [stop[0] - wanderer.x, stop[1] - wanderer.z];
      const turn = Math.round((Math.atan2(dx, -dz) - this.yaw) / (Math.PI / 4));
      goal = { metres: Math.round(Math.hypot(dx, dz) / 5) * 5, turn: ((turn % 8) + 8) % 8 };
    }
    if (
      near === state.near &&
      goal?.metres === state.goal?.metres &&
      goal?.turn === state.goal?.turn
    ) {
      return;
    }
    this.state = { near, goal };
    this.options.onState(this.state);
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (width === 0 || height === 0) return;
    const small = width < 700;
    // Up close the letters are finer: there is little else to draw.
    const grow = COARSER[this.coarse]! * (this.posing ? POSING.letters : 1);
    const [w, h] = small ? [5.5, 9.5] : [7, 12];
    const aspect = this.renderer.resize(width, height, w * grow, h * grow);
    this.view.resize(this.renderer.cols, this.renderer.rows, aspect);
    this.dragon.resize(this.renderer.cols, this.renderer.rows);
    this.lettering.resize(this.renderer.cols, this.renderer.rows);
  }

  /** Moving the window to another screen changes the pixels, not the size. */
  private watchDensity() {
    const { signal } = this.abort;
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        this.resize();
        this.watchDensity();
      },
      { signal, once: true },
    );
  }

  private get walking() {
    return this.scene.kind === 'walk' && !this.trip;
  }

  private get posing() {
    return this.scene.kind === 'hero';
  }

  private listen() {
    const { signal } = this.abort;
    const { canvas } = this;
    window.addEventListener(
      'keydown',
      (e) => {
        const typing = e.target instanceof HTMLElement && e.target.closest('dialog, input');
        if (!this.walking || typing || e.ctrlKey || e.metaKey || e.altKey) return;
        if (!(e.code in KEYS)) return;
        this.keys.add(e.code);
        e.preventDefault();
      },
      { signal },
    );
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), { signal });
    window.addEventListener('blur', () => this.keys.clear(), { signal });

    canvas.addEventListener(
      'pointerdown',
      (e) => {
        // Only the main button and the first finger.
        if ((!this.walking && !this.posing) || e.button !== 0 || !e.isPrimary) return;
        this.drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
        canvas.setPointerCapture(e.pointerId);
      },
      { signal },
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        const { drag } = this;
        if (!drag || drag.id !== e.pointerId) return;
        const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
        if (!drag.moved && Math.hypot(dx, dy) < DRAG_START) return;
        if (this.posing) this.turn(-dx * 0.012);
        else this.yaw -= dx * 0.005;
        this.pitch = Math.max(PITCH.min, Math.min(PITCH.max, this.pitch + dy * 0.004));
        this.drag = { ...drag, x: e.clientX, y: e.clientY, moved: true };
      },
      { signal },
    );
    canvas.addEventListener(
      'pointerup',
      (e) => {
        const { drag } = this;
        if (!drag || drag.id !== e.pointerId) return;
        this.drag = null;
        if (!drag.moved && this.posing) this.act('flourish');
        if (drag.moved || !this.walking) return;
        const box = canvas.getBoundingClientRect();
        const spot = this.view.pick(
          (e.clientX - box.left) / box.width,
          (e.clientY - box.top) / box.height,
          footing,
        );
        if (spot) this.wanderer.goTo([spot.x, spot.z]);
      },
      { signal },
    );
    canvas.addEventListener(
      'lostpointercapture',
      (e) => {
        if (this.drag?.id === e.pointerId) this.drag = null;
      },
      { signal },
    );
  }

  /** Direction asked for with the keys, turned to where the camera looks. */
  private push(): Spot | null {
    let [side, ahead] = [0, 0];
    for (const key of this.keys) {
      side += KEYS[key]![0];
      ahead += KEYS[key]![1];
    }
    if (side === 0 && ahead === 0) return null;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    return [ahead * sin + side * cos, -ahead * cos + side * sin];
  }

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    if (this.options.lowPower && elapsed < LOW_POWER_FRAME) return;
    this.last = now;
    if (this.host.clientWidth === 0) return;
    this.watchPace(elapsed);
    this.step(Math.min(MAX_FRAME, elapsed));
  };

  /** Trades detail for smoothness when the machine cannot keep up. */
  private watchPace(elapsed: number) {
    // Long gaps are a hidden tab, not a slow machine.
    if (elapsed > 0.2 || this.paceSettled) return;
    this.pace += (elapsed - this.pace) * 0.02;
    if (this.trial) {
      if (this.time - this.trial.since < TRIAL.seconds) return;
      // No faster: something else sets the pace, such as a browser saving battery.
      if (this.pace > this.trial.pace * TRIAL.gain) {
        this.coarse -= 1;
        this.paceSettled = true;
        this.resize();
      }
      this.trial = null;
      return;
    }
    const limit = this.options.lowPower ? SLOW_FRAME * 2 : SLOW_FRAME;
    if (this.time > 4 && this.pace > limit && this.coarse < COARSER.length - 1) {
      this.coarse += 1;
      this.trial = { pace: this.pace, since: this.time };
      this.resize();
    }
  }

  private step(dt: number) {
    this.time += dt;
    const calm = this.options.reducedMotion;
    const { wanderer } = this;
    if (this.walking) wanderer.update(this.push(), dt);
    else wanderer.moving = false;
    this.takeTrip();
    this.moveKnight(dt, calm);
    this.publish();

    const age = this.time - this.sceneSince;
    this.light.uTime.value = calm ? FROZEN : this.time;
    this.hope = this.nextHope(age, dt);
    this.light.uHope.value = this.hope;
    this.light.uWave.value =
      calm || this.scene.kind !== 'dawn' || age > 7 ? -1 : Math.max(0, age - 0.4) * RING_SPEED;

    this.moveProps(dt, calm);
    this.moveCamera(age, dt);
    this.view.update();
    this.light.uCamera.value.copy(this.view.position);
    this.paint(age, dt);
    this.renderer.fade = calm ? 1 : Math.min(1, this.time / 1.4, this.eyelids(age));
    this.renderer.render(this.valley.scene, this.view.camera);
  }

  private moveKnight(dt: number, calm: boolean) {
    const { wanderer, scene, posing } = this;
    const { knight } = this.valley;
    const due = this.pending.filter(({ at }) => at <= this.time);
    this.pending = this.pending.filter(({ at }) => at > this.time);
    for (const { then } of due) then();

    knight.group.visible =
      scene.kind !== 'title' && scene.kind !== 'prologue' && scene.kind !== 'answer';
    const heading = posing ? POSING.yaw + Math.PI + POSING.turn + this.spin : wanderer.heading;
    const { x, y, z, moving, walked } = wanderer;
    const landed = knight.update({ x, y, z, heading, moving, walked }, dt, calm);
    this.light.uFeet.value.set(x, y, z, knight.group.visible ? 0.6 : 0);
    if (calm) return;
    if (landed) this.dust.feed(x, y, z, 5, 1, 0.22, 0.5);
    if (posing) this.sparks.feed(x, y, z, 5, dt, 0.35, 5);
    if (knight.group.visible && knight.burning) {
      const { tip } = knight;
      this.sparks.feed(tip.x, tip.y - 0.3, tip.z, 9, dt, 0.22, 0.25);
    }
  }

  private takeTrip() {
    const { trip } = this;
    if (!trip) return;
    const age = this.time - trip.since;
    if (age > TRAVEL_SECONDS && !trip.moved) {
      trip.moved = true;
      this.stand(trip.id);
    }
    if (age > TRAVEL_SECONDS * 2) {
      this.trip = null;
      trip.arrive();
    }
  }

  /** The picture goes dark while travelling, and opens slowly on some scenes. */
  private eyelids(age: number): number {
    if (this.trip) {
      return Math.abs((this.time - this.trip.since) / TRAVEL_SECONDS - 1);
    }
    if (this.scene.kind === 'boss' || this.scene.kind === 'epilogue') return smoothstep(0, 1, age);
    if (this.scene.kind === 'close') return smoothstep(0, 1.6, age);
    return 1;
  }

  /** The title and the tale remember the kingdom alight; then night falls on it. */
  private nextHope(age: number, dt: number): number {
    const { scene } = this;
    const calm = this.options.reducedMotion;
    if (scene.kind === 'dawn' && !calm) {
      return Math.max(this.hope, smoothstep(0.4, HOPE_SECONDS, age));
    }
    const wanted =
      scene.kind === 'title'
        ? this.won
          ? 0.95
          : 0.62
        : scene.kind === 'prologue'
          ? [0.62, 0.7, 0.5, 0.26, 0.06, 0][scene.beat]!
          : scene.kind === 'boss'
            ? 0.12 + this.pose.heart * 0.12
            : scene.kind === 'dawn'
              ? 1
              : scene.kind === 'hero'
                ? 0.4
                : this.wantedHope;
    if (calm || this.time < 0.1) return wanted;
    return this.hope + (wanted - this.hope) * (1 - Math.exp(-dt * 1.1));
  }

  private moveProps(dt: number, calm: boolean) {
    const { tilt, rise, pose, wanted, valley, lean, inset } = this;
    if (calm) {
      Object.assign(tilt, { now: tilt.wanted, speed: 0 });
      rise.now = rise.wanted;
      Object.assign(lean, inset);
      this.shake = 0;
    } else {
      // A heavy beam: it goes past its place and comes back.
      tilt.speed += ((tilt.wanted - tilt.now) * 14 - tilt.speed * 2.6) * dt;
      tilt.now += tilt.speed * dt;
      const ease = (rate: number) => 1 - Math.exp(-dt * rate);
      rise.now += (rise.wanted - rise.now) * ease(1.6);
      lean.right += (inset.right - lean.right) * ease(3);
      lean.bottom += (inset.bottom - lean.bottom) * ease(3);
      pose.wound += (wanted.wound - pose.wound) * ease(1.5);
      pose.heart += (wanted.heart - pose.heart) * ease(1.2);
      pose.undone += (wanted.undone - pose.undone) * ease(0.55);
      pose.struck = Math.max(0, pose.struck - dt * 1.4);
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    const lit = this.fires.includes('golems');
    const height = Math.max(rise.now, lit ? 1 : 0);
    const breath = lit && !calm ? Math.sin(this.time * 1.1) * 0.12 : 0;
    valley.scales.rotation.z = tilt.now * 0.3 + (calm ? 0 : Math.sin(this.time * 0.7) * 0.012);
    valley.seven.position.y = (height - 1) * 7.5 + breath;
    this.view.shift(lean.right / 2, lean.bottom / 2);
  }

  private moveCamera(age: number, dt: number) {
    const { wanderer, scene } = this;
    const calm = this.options.reducedMotion;
    const place = new THREE.Vector3();
    const look = new THREE.Vector3();
    let pull = 1.6;
    const sway = calm ? 0 : Math.sin(this.time * 0.35);

    if (scene.kind === 'title') {
      const turn = calm ? 0 : this.time * 0.06;
      place.set(4 + Math.sin(turn) * 20, 15 + Math.sin(turn * 1.7) * 2.5, 88);
      look.set(12 + Math.sin(turn) * 5, 33, -40);
      pull = 1.2;
    } else if (scene.kind === 'prologue') {
      this.tellCamera(scene.beat, calm ? 0 : age, place, look);
      pull = 0.8;
    } else if (scene.kind === 'hero') {
      const { yaw } = POSING;
      // With the panel below there is less height for the same knight.
      const distance = POSING.distance * (1 + this.lean.bottom * 0.65);
      place.set(
        wanderer.x - Math.sin(yaw) * distance + sway * 0.12,
        wanderer.y + 1.75,
        wanderer.z + Math.cos(yaw) * distance,
      );
      look.set(wanderer.x, wanderer.y + 1.38, wanderer.z);
    } else if (scene.kind === 'boss') {
      // From behind the knight's right shoulder, looking up at what comes over the hills.
      const { x, y, z } = wanderer;
      const [sin, cos] = [Math.sin(wanderer.heading), Math.cos(wanderer.heading)];
      place.set(x - sin * 7 + cos * (3 + sway * 0.3), y + 1.9, z + cos * 7 + sin * 3);
      look.set(x + sin * 20 + cos * 3, y + 5.5, z - cos * 20 + sin * 3);
    } else if (scene.kind === 'dawn') {
      // The knight turns to each mountain as its fire answers.
      const answering = (age - ANSWER.first + 0.4) / ANSWER.gap;
      const index = Math.max(0, Math.min(CHAIN.length - 1, Math.floor(answering)));
      this.lookPastKnight(CHAIN[index]!, place, look);
      pull = 1.9;
    } else if (scene.kind === 'answer') {
      if (age < KINDLE_SECONDS || calm) {
        const [x, y, z] = BRAZIERS[scene.id];
        const [sx, , sz] = shotOf(scene.id).from;
        const far = Math.hypot(sx - x, sz - z);
        place.set(x + ((sx - x) / far) * 13, y + 1.5, z + ((sz - z) / far) * 13);
        look.set(x, y + 1.6, z);
        pull = 2.4;
      } else {
        this.lookAtPeak(TRIALS.indexOf(scene.id), place, look, BRAZIERS[scene.id]);
        pull = 1.7;
      }
    } else if (scene.kind === 'place' || scene.kind === 'epilogue') {
      const { from, to } = shotOf(scene.kind === 'place' ? scene.id : 'hall');
      place.set(from[0] + sway * 1.4, from[1], from[2]);
      look.set(...to);
    } else if (scene.kind === 'close') {
      const front = wanderer.heading + 0.5;
      place.set(
        wanderer.x + Math.sin(front) * 6,
        wanderer.y + 1.9,
        wanderer.z - Math.cos(front) * 6,
      );
      look.set(wanderer.x, wanderer.y + 1.5, wanderer.z);
    } else {
      if (wanderer.moving && !this.drag) {
        const behind = Math.atan2(
          Math.sin(wanderer.heading - this.yaw),
          Math.cos(wanderer.heading - this.yaw),
        );
        // Walking towards the camera should not swing it round.
        if (Math.abs(behind) < 2.3) this.yaw += behind * Math.min(1, dt * 0.9);
      }
      const flat = Math.cos(this.pitch) * CAMERA_DISTANCE;
      const [x, z] = [
        wanderer.x - Math.sin(this.yaw) * flat,
        wanderer.z + Math.cos(this.yaw) * flat,
      ];
      const y = wanderer.y + 1.5 + Math.sin(this.pitch) * CAMERA_DISTANCE;
      place.set(x, Math.max(y, ground(x, z) + 1.6), z);
      look.set(wanderer.x, wanderer.y + 1.8, wanderer.z);
      pull = age < 2.5 ? 2.4 : 7;
    }
    this.view.aim(place, look, this.cut ? Infinity : pull, dt);
    this.cut = false;
    // Never let it sink into a hill on the way.
    const { position, target } = this.view;
    position.y = Math.max(position.y, ground(position.x, position.z) + 1.4);
    if (this.shake > 0) {
      const jolt = this.shake ** 2 * 0.9;
      target.x += Math.sin(this.time * 61) * jolt;
      target.y += Math.sin(this.time * 73) * jolt;
    }
  }

  /** Each line of the tale has its own view of the valley. */
  private tellCamera(beat: number, age: number, place: THREE.Vector3, look: THREE.Vector3) {
    const [bx, by, bz] = BEACON_FIRE;
    if (beat === 0) {
      place.set(bx - 34 + age, by + 7, bz + 40);
      look.set(bx, by + 6, bz);
    } else if (beat === 1) {
      place.set(bx - 14, by + 8 + age * 0.4, bz + 26);
      look.set(bx + 6, by + 24, bz - 90);
    } else if (beat === 2) {
      place.set(-2 + age, 22, 62);
      look.set(-30, 5, 40);
    } else {
      place.set(4, 13 + age * 0.35, 84);
      look.set(12, 40 - (beat - 3) * 4, -50);
    }
  }

  /** Looks at a far peak from behind the fire it answers. */
  private lookAtPeak(
    index: number,
    place: THREE.Vector3,
    look: THREE.Vector3,
    [x, y, z] = BEACON_FIRE,
  ) {
    const [px, py, pz] = CHAIN[index]!;
    const [dx, dz] = [px - x, pz - z];
    const far = Math.hypot(dx, dz);
    place.set(x - (dx / far) * 27, y + 9, z - (dz / far) * 27);
    // High summits need the head tilted back; the fire stays in the upper third.
    const climb = Math.atan2(py + BOWL - place.y, far + 27) - 0.17;
    look.copy(place).add(new THREE.Vector3((dx / far) * 60, Math.tan(climb) * 60, (dz / far) * 60));
  }

  /** From behind the knight's shoulder, who faces a peak too. */
  private lookPastKnight([px, py, pz]: Point, place: THREE.Vector3, look: THREE.Vector3) {
    const { wanderer } = this;
    const { x, y, z } = wanderer;
    wanderer.heading = Math.atan2(px - x, z - pz);
    const [sin, cos] = [Math.sin(wanderer.heading), Math.cos(wanderer.heading)];
    place.set(x - sin * 7 + cos * 2.4, y + 2, z + cos * 7 + sin * 2.4);
    const climb = Math.atan2(py + BOWL - place.y, Math.hypot(px - x, pz - z) + 7) - 0.22;
    look.copy(place).add(new THREE.Vector3(sin * 60, Math.tan(climb) * 60, -cos * 60));
  }

  /** How long each peak has been burning, or null while it is dark. */
  private peakAge(index: number, age: number): number | null {
    const { scene } = this;
    const id = TRIALS[index]!;
    if (scene.kind === 'title') return 99;
    if (scene.kind === 'prologue') {
      if (scene.beat < DARKENING.beat) return 99;
      if (scene.beat > DARKENING.beat || this.options.reducedMotion) return null;
      return age < DARKENING.first + index * DARKENING.gap ? 99 : null;
    }
    if (scene.kind === 'dawn') {
      return this.options.reducedMotion ? 9 : age - ANSWER.first - index * ANSWER.gap;
    }
    if (this.won) return 99;
    if (!this.fires.includes(id) && !(scene.kind === 'answer' && scene.id === id)) return null;
    const since = this.litSince.get(id);
    return since === undefined || this.options.reducedMotion
      ? 99
      : this.time - since - KINDLE_SECONDS - 0.7;
  }

  private beaconAge(age: number): number | null {
    const { scene } = this;
    if (scene.kind === 'title') return 99;
    if (scene.kind === 'prologue') {
      const out = DARKENING.first + CHAIN.length * DARKENING.gap;
      return scene.beat < DARKENING.beat ||
        (scene.beat === DARKENING.beat && age < out && !this.options.reducedMotion)
        ? 99
        : null;
    }
    if (scene.kind === 'dawn') return this.options.reducedMotion ? 99 : age;
    return this.won ? 99 : null;
  }

  private paint(age: number, dt: number) {
    const { layer } = this.renderer;
    const { view, scene } = this;
    const calm = this.options.reducedMotion;
    const time = calm ? FROZEN : this.time;
    const lights = this.light.uFires.value;
    const flicker = 0.9 + 0.1 * Math.sin(time * 11) * Math.sin(time * 4.3);
    layer.clear();
    for (const light of lights) light.w = 0;

    this.paintFires(age, dt, time, flicker);

    const story = scene.kind === 'title' || scene.kind === 'prologue';
    if (!story) {
      for (const { who, at, only } of PEOPLE) {
        const here = !only || (only === 'won' ? this.won : scene.kind === 'epilogue');
        if (here) drawPerson(layer, view, who, at, time);
      }
      const { x, y, z } = this.valley.knight.lamp;
      lights[1]!.set(x, y, z, 0.42 * flicker);
      if (scene.kind === 'hero') this.lightPose(flicker);
    }
    if (scene.kind === 'walk' && this.goal) {
      drawBeam(layer, view, SITES[this.goal].at, time, 1);
    }
    if (scene.kind === 'walk' && !this.won && !calm) drawPasser(layer, this.time, 47);
    if (scene.kind === 'prologue' && scene.beat >= 3) {
      const open = scene.beat === 3 ? smoothstep(0.8, 2.6, age) : scene.beat === 4 ? 1 : 0;
      drawEyes(layer, calm && open > 0 ? 1 : open, time);
    }
    if (scene.kind === 'place') this.paintTrial(scene.id, dt, time);
    if (scene.kind === 'boss') this.paintDragon(scene.rear, age, dt);
    if (!calm) this.bolts.draw(layer, view, dt);
    this.sparks.update(layer, view, dt);
    this.smoke.update(layer, view, dt);
    this.dust.update(layer, view, dt);

    const title = scene.kind === 'title';
    const strength = title ? 1 : this.leftTitle ? 1 - age * 1.6 : 0;
    this.lettering.draw(layer, calm ? 60 : title ? age : this.time, strength);
  }

  /** A warm light from the front and a cold one from behind, as if posing for a portrait. */
  private lightPose(flicker: number) {
    const { x, y, z } = this.wanderer;
    const front = POSING.yaw + Math.PI - 0.7;
    this.light.uFires.value[12]!.set(
      x + Math.sin(front) * 3.6,
      y + 3.4,
      z - Math.cos(front) * 3.6,
      0.62 * flicker,
    );
  }

  private paintFires(age: number, dt: number, time: number, flicker: number) {
    const { layer } = this.renderer;
    const { view, scene } = this;
    const calm = this.options.reducedMotion;
    const lights = this.light.uFires.value;

    const beacon = this.beaconAge(age);
    if (beacon !== null) {
      const size = 3.4 * smoothstep(0, 1.2, beacon) * (1 + 0.8 * Math.exp(-beacon * 1.4));
      drawFlame(layer, view, BEACON_FIRE, size, time);
      lights[0]!.set(...BEACON_FIRE, 1.5 * flicker * smoothstep(0, 1, beacon));
      if (!calm) this.sparks.feed(...BEACON_FIRE, 26, dt);
    }
    FAR_FIRES.forEach((spot, i) => {
      const lit = this.peakAge(i, age);
      if (lit === null || lit < 0) return;
      const grown = smoothstep(0, 0.8, lit);
      drawFlame(layer, view, spot, (7 + 8 * Math.exp(-lit * 1.6)) * grown, time + i * 7);
      lights[2 + i]!.set(...spot, 2.6 * grown * flicker);
    });
    TRIALS.forEach((id, i) => {
      const kindling = scene.kind === 'answer' && scene.id === id;
      const always = scene.kind === 'title' || (scene.kind === 'prologue' && scene.beat < 4);
      if (!kindling && !always && !this.won && !this.fires.includes(id)) return;
      const since = this.litSince.get(id);
      const lit = since === undefined || calm ? 9 : this.time - since - 0.5;
      if (lit < 0) return;
      const spot = BRAZIERS[id];
      const grown = smoothstep(0, 0.9, lit);
      drawFlame(layer, view, spot, (2.2 + 2.6 * Math.exp(-lit * 1.3)) * grown, time + i * 3);
      lights[7 + i]!.set(...spot, 1.1 * grown * flicker);
      if (kindling && !calm && lit < 1.6) this.sparks.feed(...spot, 70, dt, 1.3);
    });
    // The forge never went out completely.
    if (!calm && scene.kind !== 'boss') this.smoke.feed(...CHIMNEY, 5, dt, 0.5);
  }

  private paintTrial(id: PlaceId, dt: number, time: number) {
    const { layer } = this.renderer;
    const { view } = this;
    const lights = this.light.uFires.value;
    if (id === 'forest') {
      const at = view.project(...ECHO_AT);
      if (at) this.echo.draw(layer, at.col, at.row, 0.001, time, dt);
      lights[12]!.set(...ECHO_AT, 0.7);
    }
    if (id === 'archive' && this.sky) {
      drawSky(layer, view, SKY_AT, time * 0.05, this.sky, time, 1);
      lights[12]!.set(...SKY_AT, this.sky.joined ? 1 : 0.45);
    }
    if (id === 'forge') {
      lights[12]!.set(ANVIL[0], ANVIL[1] + 0.6, ANVIL[2], 0.15 + this.heat * 1.3);
      const at = view.project(...ANVIL);
      if (at && this.heat > 0.05) {
        const wide = Math.max(2, Math.round(at.colsPerMetre * 1.1));
        for (let x = -wide; x <= wide; x++) {
          for (const y of [0, -1]) {
            const heat = this.heat * (1 - Math.abs(x / wide) * 0.35);
            layer.char(
              Math.round(at.col) + x,
              Math.round(at.row) + y,
              y ? '=' : '#',
              [Math.min(1, 0.3 + heat), heat ** 1.7 * 0.85, heat ** 4 * 0.6],
              { depth: at.depth - 0.004, glow: heat, paper: 0.1 },
            );
          }
        }
      }
    }
    if (id === 'golems') {
      const awake = Math.max(this.rise.now, this.fires.includes('golems') ? 1 : 0);
      const [x, z] = SITES.golems.at;
      lights[12]!.set(x - 1, ground(x, z) + 8 * awake, z + 4, awake * 0.6);
    }
  }

  private paintDragon(rear: boolean, age: number, dt: number) {
    const { layer, cols, rows } = this.renderer;
    const { pose, lean } = this;
    const calm = this.options.reducedMotion;
    const up = calm ? 1 : smoothstep(0.4, 3.6, age);
    // It comes up from behind the hills, then over them.
    const depth = (calm || age > 2.6 ? 42 : 150) / FAR;
    const since = this.time - this.roarSince;
    pose.breath = calm ? 0 : smoothstep(0, 0.4, since) * (1 - smoothstep(1.7, 2.4, since));
    this.rearing += ((rear ? 1 : 0) - this.rearing) * (calm ? 1 : 1 - Math.exp(-dt * 1.4));
    const middle = 0.4 - lean.bottom * 0.12 - this.rearing * 0.3;
    this.dragon.draw(
      layer,
      (cols / 2) * (1 - lean.right),
      rows * (middle + (1 - up) * 0.9),
      depth,
      calm ? 0.4 : this.time,
      calm ? 0 : dt,
      pose,
    );
    const [x, y, z] = BEACON_FIRE;
    const light = this.light.uFires.value[12]!;
    light.set(x - 2, y + 8, z + 6, 0.35 + pose.breath * 2.4 + pose.heart * 1.4);
    if (pose.breath > 0.3) this.shake = Math.max(this.shake, 0.35);
  }
}
