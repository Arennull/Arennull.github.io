import * as THREE from 'three';
import { AsciiRenderer } from '../engine/AsciiRenderer';
import { loadFont } from '../engine/glyphs';
import { Dragon } from './dragon';
import { Sparks, drawFlame } from './flames';
import { Lettering } from './lettering';
import { FAR, createLight, type Light } from './surface';
import { BEACON, CHAIN, footing, ground, smoothstep, type Spot } from './terrain';
import { BOWL, buildValley } from './valley';
import { View } from './View';
import { Wanderer } from './wanderer';

export type Mode = 'title' | 'walk' | 'dragon';

export interface RealmState {
  /** The traveller is close enough to light the beacon. */
  near: boolean;
  lit: boolean;
}

export interface RealmOptions {
  title: string;
  reducedMotion: boolean;
  lowPower: boolean;
  onState: (state: RealmState) => void;
}

const REACH = 9;
const CAMERA_DISTANCE = 17;
const PITCH = { rest: 0.34, min: 0.12, max: 1 };
const RING_SPEED = 48;
const HOPE_SECONDS = 7;
/** When the first far beacon answers, and how long between one and the next. */
const ANSWER = { first: 2.2, gap: 1.5 };
const SHOT_SECONDS = 11.5;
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

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const BEACON_FIRE = [BEACON[0], ground(...BEACON) + BOWL, BEACON[1]] as const;
const FAR_FIRES = CHAIN.map(([x, y, z]) => [x, y + BOWL * 1.5, z] as const);

/** The living picture: the valley, who walks it and what burns in it. */
export class Realm {
  private readonly renderer: AsciiRenderer;
  private readonly view = new View();
  private readonly light: Light = createLight();
  private readonly valley: ReturnType<typeof buildValley>;
  private readonly wanderer = new Wanderer();
  private readonly sparks: Sparks;
  private readonly dragon: Dragon;
  private readonly lettering: Lettering;
  private readonly keys = new Set<string>();
  private readonly observer: ResizeObserver;
  private readonly abort = new AbortController();

  private mode: Mode = 'title';
  private state: RealmState = { near: false, lit: false };
  private frame = 0;
  private last = 0;
  private time = 0;
  private modeSince = 0;
  private litSince = -1;
  /** Follows the light the story asks for: see `uHope`. */
  private hope = 0;
  private yaw = Math.PI / 4;
  private pitch = PITCH.rest;
  private coarse = 0;
  private pace = 0;
  private trial: { pace: number; since: number } | null = null;
  private paceSettled = false;
  private cut = true;
  private drag: { x: number; y: number; moved: boolean; id: number } | null = null;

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
    this.sparks = new Sparks(options.lowPower ? 60 : 180);
    this.dragon = new Dragon(this.renderer.lineTable);
    this.lettering = new Lettering(options.title, this.renderer.inkTable);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.watchDensity();
    this.listen();
    this.frame = requestAnimationFrame(this.tick);
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.modeSince = this.time;
    this.keys.clear();
    this.wanderer.halt();
    if (this.options.reducedMotion) this.cut = true;
  }

  /** Sets the beacon alight, if the traveller is next to it. */
  lightBeacon() {
    if (!this.state.near || this.state.lit) return;
    this.litSince = this.time;
    this.wanderer.halt();
    this.publish({ ...this.state, lit: true });
  }

  /** Walks to the foot of the beacon. */
  walkToBeacon() {
    this.wanderer.goTo([BEACON[0] - 4, BEACON[1] + 4]);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.observer.disconnect();
    this.valley.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  private publish(state: RealmState) {
    this.state = state;
    this.options.onState(state);
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (width === 0 || height === 0) return;
    const small = width < 700;
    const grow = COARSER[this.coarse]!;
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

  private listen() {
    const { signal } = this.abort;
    const { canvas } = this;
    window.addEventListener(
      'keydown',
      (e) => {
        const typing = e.target instanceof HTMLElement && e.target.closest('dialog, input');
        if (this.mode !== 'walk' || typing || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'KeyE') this.lightBeacon();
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
        if (this.mode !== 'walk' || e.button !== 0 || !e.isPrimary) return;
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
        this.yaw -= dx * 0.005;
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
        if (drag.moved || this.mode !== 'walk') return;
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
    const { wanderer, state } = this;
    const sinceLit = this.litSince < 0 ? -1 : this.time - this.litSince;
    const watching = sinceLit >= 0 && sinceLit < SHOT_SECONDS && !this.options.reducedMotion;

    if (this.mode === 'walk' && !watching) wanderer.update(this.push(), dt);
    else wanderer.moving = false;
    const near =
      this.mode === 'walk' && Math.hypot(wanderer.x - BEACON[0], wanderer.z - BEACON[1]) < REACH;
    if (near !== state.near) this.publish({ ...state, near });

    this.light.uTime.value = this.options.reducedMotion ? FROZEN : this.time;
    this.hope = this.nextHope(sinceLit, dt);
    this.light.uHope.value = this.hope;
    this.light.uWave.value =
      this.options.reducedMotion || sinceLit < 0 || sinceLit > 7 ? -1 : sinceLit * RING_SPEED;

    this.moveCamera(dt, watching);
    this.view.update();
    this.light.uCamera.value.copy(this.view.position);
    this.paint(dt, sinceLit);
    this.renderer.fade = this.options.reducedMotion ? 1 : Math.min(1, this.time / 1.4);
    this.renderer.render(this.valley.scene, this.view.camera);
  }

  /** The title remembers the kingdom alight; setting out, night falls on it. */
  private nextHope(sinceLit: number, dt: number): number {
    // Only the walk in which it was lit sees the dawn come with the wave.
    const dawning = sinceLit >= 0 && this.modeSince <= this.litSince;
    if (this.mode === 'walk' && dawning && !this.options.reducedMotion) {
      return smoothstep(0.4, HOPE_SECONDS, sinceLit);
    }
    const wanted =
      this.mode === 'title' ? 0.62 : this.mode === 'dragon' ? 0.12 : Number(sinceLit >= 0);
    if (this.options.reducedMotion || this.time < 0.1) return wanted;
    return this.hope + (wanted - this.hope) * (1 - Math.exp(-dt * 1.1));
  }

  private moveCamera(dt: number, watching: boolean) {
    const { wanderer } = this;
    const still = this.options.reducedMotion;
    const place = vec(0, 0, 0);
    const look = vec(0, 0, 0);
    let pull: number;
    if (this.mode === 'title') {
      const sway = still ? 0 : this.time * 0.06;
      place.set(4 + Math.sin(sway) * 20, 15 + Math.sin(sway * 1.7) * 2.5, 88);
      look.set(12 + Math.sin(sway) * 5, 33, -40);
      pull = 1.2;
    } else if (this.mode === 'dragon') {
      const sway = still ? 0 : Math.sin(this.time * 0.4);
      place.set(-6 + sway * 2, 11, 40);
      look.set(8, 25, -60);
      pull = 1.8;
    } else if (watching) {
      // Step back from the fire and look at the mountains, where the others answer.
      const answering = (this.time - this.litSince - ANSWER.first + 0.4) / ANSWER.gap;
      const spot = CHAIN[Math.max(0, Math.min(CHAIN.length - 1, Math.floor(answering)))]!;
      const [dx, dz] = [spot[0] - BEACON[0], spot[2] - BEACON[1]];
      const far = Math.hypot(dx, dz);
      place.set(BEACON[0] - (dx / far) * 27, BEACON_FIRE[1] + 9, BEACON[1] - (dz / far) * 27);
      // High summits need the head tilted back; the fire stays in the upper third.
      const climb = Math.atan2(spot[1] + BOWL - place.y, far + 27) - 0.17;
      look.copy(place).add(vec((dx / far) * 60, Math.tan(climb) * 60, (dz / far) * 60));
      pull = 1.9;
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
      look.set(wanderer.x, wanderer.y + 3.2, wanderer.z);
      pull = this.time - this.modeSince < 2.5 ? 2.4 : 7;
    }
    this.view.aim(place, look, this.cut ? Infinity : pull, dt);
    this.cut = false;
    // Never let it sink into a hill on the way.
    const { position } = this.view;
    position.y = Math.max(position.y, ground(position.x, position.z) + 1.4);
  }

  private paint(dt: number, sinceLit: number) {
    const { layer } = this.renderer;
    const { view, wanderer } = this;
    const calm = this.options.reducedMotion;
    const time = calm ? FROZEN : this.time;
    const fires = this.light.uFires.value;
    const flicker = 0.9 + 0.1 * Math.sin(time * 11) * Math.sin(time * 4.3);
    layer.clear();
    for (const fire of fires) fire.w = 0;

    // In the memory of the title every beacon burns.
    if (this.mode === 'title') sinceLit = 99;
    if (sinceLit >= 0) {
      const size = 3.4 * smoothstep(0, 1.2, sinceLit) * (1 + 0.8 * Math.exp(-sinceLit * 1.4));
      drawFlame(layer, view, BEACON_FIRE, size, time);
      fires[0]!.set(...BEACON_FIRE, 1.5 * flicker * smoothstep(0, 1, sinceLit));
      if (!calm) this.sparks.feed(...BEACON_FIRE, 26, dt);
      FAR_FIRES.forEach((spot, i) => {
        const age = calm ? 9 : sinceLit - ANSWER.first - i * ANSWER.gap;
        if (age < 0) return;
        const grown = smoothstep(0, 0.8, age);
        drawFlame(layer, view, spot, (7 + 8 * Math.exp(-age * 1.6)) * grown, time + i * 7);
        fires[2 + i]!.set(...spot, 2.6 * grown * flicker);
      });
    }

    if (this.mode === 'walk') {
      wanderer.draw(layer, view, this.yaw, time);
      fires[1]!.set(wanderer.x, wanderer.y + 2.4, wanderer.z, 0.42 * flicker);
    }

    if (this.mode === 'dragon') this.paintDragon(dt);
    this.sparks.update(layer, view, dt);

    const age = this.time - this.modeSince;
    const strength = this.mode === 'title' ? 1 : Math.max(0, 1 - age * 1.6);
    const shown = this.mode === 'title' ? age : this.time;
    this.lettering.draw(layer, calm ? 60 : shown, strength);
  }

  private paintDragon(dt: number) {
    const { layer, cols, rows } = this.renderer;
    const age = this.time - this.modeSince;
    const calm = this.options.reducedMotion;
    const rise = calm ? 1 : smoothstep(0.4, 3.6, age);
    // It comes up from behind the hills, then over them.
    const depth = (calm || age > 2.6 ? 26 : 150) / FAR;
    const cycle = (age - 4) % 6.5;
    const breath =
      calm || age < 4 ? 0 : smoothstep(0, 0.5, cycle) * (1 - smoothstep(2.2, 2.9, cycle));
    const row = rows * (0.4 + (1 - rise) * 0.8);
    this.dragon.draw(layer, cols / 2, row, depth, calm ? 0.4 : this.time, calm ? 0 : dt, breath);
    this.light.uFires.value[1]!.set(2, 16, 6, 0.5 + breath * 2.6);
  }
}
