import { EDGE, PLACES } from '../../content/world';
import type { Audio } from '../engine/audio';
import type { Input } from '../engine/input';
import type { Stage, StageStats } from '../engine/stage';
import type { Choice } from '../game/dialogue';
import type { Blow, Mood } from '../game/duel';
import {
  freshStart,
  IDLE,
  Session,
  type Cue,
  type EncounterChoice,
  type Scene,
  type Start,
} from '../game/session';
import { load, store, type Loaded } from '../game/save';
import {
  FULL_HEALTH,
  objective,
  type NpcId,
  type Objective,
  type RubbingId,
  type Story,
} from '../game/story';
import type { L10n } from '../lib/types';
import type { Boom } from '../world/boom';
import { follow, newBoom } from '../world/boom';
import type { Thing } from '../world/level';
import type { Valley } from '../world/valley';
import { parseSettings, SETTINGS_KEY, type Quality, type Settings } from './settings';
import { Soundscape } from './soundscape';

export type Phase = 'loading' | 'title' | 'playing' | 'paused' | 'ending' | 'error';
export type Trouble = 'webgl' | 'load' | 'lost';

export type Notice =
  | { kind: 'saved' | 'unsaved' | 'rubbed' | 'gotBread' | 'gotStone' | 'eaten' }
  | { kind: 'place' | 'words'; text: L10n };

/** Everything the screens show. A new object only when something in it changes. */
export interface View {
  phase: Phase;
  trouble: Trouble | null;
  progress: number;
  saved: Loaded['kind'];
  journal: boolean;
  story: Story;
  objective: Objective;
  scene: Scene['kind'];
  offer: Thing | null;
  speaker: NpcId | null;
  text: L10n | null;
  choices: readonly Choice[];
  encounter: readonly EncounterChoice[];
  naming: { said: readonly RubbingId[]; order: readonly RubbingId[] } | null;
  /** Null when nobody is fighting. Shares from 0 to 1. */
  duel: { stamina: number; foe: number } | null;
  notice: (Notice & { id: number }) | null;
  /** The screen goes dark: from 0 to 1. */
  dark: boolean;
  played: number;
  at: { x: number; z: number; yaw: number } | null;
}

/** What the automatic player may know. It can look, never touch. */
export interface Probe {
  me: { x: number; z: number; yaw: number };
  camera: { yaw: number };
  scene: Scene['kind'];
  offer: Thing['kind'] | null;
  objective: Objective;
  fate: Story['sentinel'];
  stone: { x: number; z: number };
  health: number;
  ending: boolean;
  duel: { x: number; z: number; mood: Mood; time: number; blow: Blow } | null;
  stats: StageStats;
}

const STEP = 1 / 60;
const FONTS = [
  '400 1em Alegreya',
  'italic 400 1em Alegreya',
  '700 1em Alegreya',
  '500 1em "Grenze Gotisch"',
];
/** After a long stop, this much time passes at most. */
const LONGEST = 0.1;
const AUTOSAVE = 25;

const startOf = (saved: Loaded): Start | null =>
  saved.kind === 'ok'
    ? {
        story: saved.save.story,
        position: saved.save.position,
        yaw: saved.save.yaw,
        played: saved.save.played,
      }
    : null;

/** Runs the game: the clock, the state of the screens, saving, and who is told what. */
export class Game {
  private view: View;
  private readonly listeners = new Set<() => void>();
  private session: Session | null = null;
  private boom: Boom | null = null;
  private readonly sound: Soundscape;
  private frame = 0;
  private before = 0;
  private left = 0;
  private time = 0;
  private savedAt = 0;
  private notices = 0;
  private saved: Loaded;
  private readonly off = new AbortController();
  settings: Settings;
  private calmSystem = false;
  /** Milliseconds between frames of the last few seconds, to choose the quality. */
  private readonly pace: number[] = [];
  private chosen: Quality = 'normal';

  constructor(
    private readonly stage: Stage,
    private readonly valley: Valley,
    private readonly input: Input,
    private readonly audio: Audio,
    private readonly storage: Storage | null,
  ) {
    this.sound = new Soundscape(audio);
    this.saved = storage ? load(storage) : { kind: 'none' };
    this.settings = parseSettings(this.read(SETTINGS_KEY));
    const start = startOf(this.saved) ?? freshStart();
    this.view = {
      phase: 'loading',
      trouble: null,
      progress: 0,
      saved: this.saved.kind,
      journal: false,
      story: start.story,
      objective: objective(start.story),
      scene: 'walk',
      offer: null,
      speaker: null,
      text: null,
      choices: [],
      encounter: [],
      naming: null,
      duel: null,
      notice: null,
      dark: false,
      played: start.played,
      at: null,
    };
    const { signal } = this.off;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.calmSystem = calm.matches;
    calm.addEventListener('change', () => (this.calmSystem = calm.matches), { signal });
    for (const press of ['pointerdown', 'keydown'] as const)
      addEventListener(press, () => audio.unlock(), { signal, capture: true });
    document.addEventListener('visibilitychange', this.visibility, { signal });
    addEventListener('pagehide', () => this.save(false), { signal });
    addEventListener('blur', () => this.pause(), { signal });
    input.onPause = () => this.pause();
    input.onJournal = () => this.toggleJournal();
    this.applySettings();
  }

  // --- For the screens -------------------------------------------------------------------

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly look = (): View => this.view;

  private show(change: Partial<View>) {
    const keys = Object.keys(change) as (keyof View)[];
    if (keys.every((key) => this.view[key] === change[key])) return;
    this.view = { ...this.view, ...change };
    for (const listener of this.listeners) listener();
  }

  private notify(notice: Notice) {
    this.show({ notice: { ...notice, id: ++this.notices } });
  }

  // --- Life ------------------------------------------------------------------------------

  async start(): Promise<void> {
    try {
      // The sounds may fail or be slow: nobody should wait for them.
      void this.audio.load().then(() => this.view.phase === 'title' && this.sound.title());
      // The browser would ask for each letter shape the first time it is seen, maybe offline.
      for (const font of FONTS) void document.fonts.load(font, 'Aáñ¿').catch(() => {});
      await this.stage.load((progress) => this.show({ progress }));
    } catch (error) {
      console.error(error);
      this.fail('load');
      return;
    }
    if (this.off.signal.aborted || this.view.phase === 'error') return;
    this.show({ phase: 'title', progress: 1 });
    this.sound.title();
    this.before = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  fail(trouble: Trouble) {
    if (this.view.phase === 'error') return;
    this.save(false);
    cancelAnimationFrame(this.frame);
    this.input.listen(false);
    this.audio.sleep(true);
    this.show({ phase: 'error', trouble });
  }

  dispose() {
    this.off.abort();
    cancelAnimationFrame(this.frame);
    this.input.dispose();
    this.audio.dispose();
    this.stage.dispose();
  }

  private readonly visibility = () => {
    if (document.hidden) {
      this.pause();
      this.save(false);
    }
    this.audio.sleep(document.hidden || this.view.phase === 'error');
  };

  newGame() {
    this.enter(freshStart());
  }
  continue() {
    const start = startOf(this.saved);
    if (start) this.enter(start);
  }

  private enter(start: Start) {
    this.session = new Session(this.valley, start);
    const { me } = this.session;
    this.boom = newBoom(me.x, me.y, me.z, me.yaw);
    this.left = 0;
    this.savedAt = this.session.played;
    this.show({
      phase: 'playing',
      journal: false,
      notice: null,
      dark: false,
      played: start.played,
    });
    this.input.listen(true);
    this.mirror();
  }

  pause() {
    if (this.view.phase !== 'playing') return;
    this.input.listen(false);
    // What was already told is not told again when it comes back.
    this.show({ phase: 'paused', journal: false, notice: null });
    this.save(false);
  }
  resume() {
    if (this.view.phase !== 'paused') return;
    this.show({ phase: 'playing' });
    this.input.listen(this.attentive);
  }
  toTitle() {
    this.save(false);
    this.session = null;
    this.boom = null;
    this.input.listen(false);
    this.show({ phase: 'title', journal: false, saved: this.saved.kind, at: null });
    this.sound.title();
  }
  /** After the end, the valley can still be walked. */
  stay() {
    if (this.view.phase !== 'ending') return;
    this.show({ phase: 'playing' });
    this.input.listen(true);
  }

  toggleJournal(open = !this.view.journal) {
    if (this.view.phase !== 'playing' || (open && (!this.walking || this.session?.duel))) return;
    this.audio.shot('page', { mix: 'interface', gain: 0.6 });
    const me = this.session?.me;
    this.show({ journal: open, notice: null, at: me ? { x: me.x, z: me.z, yaw: me.yaw } : null });
    this.input.listen(!open);
  }

  private get walking(): boolean {
    return this.session?.scene.kind === 'walk' && !this.view.journal;
  }

  /** Whether the keys are for the valley: not while something on screen waits for an answer. */
  private get attentive(): boolean {
    const scene = this.session?.scene.kind;
    return !this.view.journal && (scene === 'walk' || scene === 'ritual' || scene === 'fallen');
  }

  // --- What the person answers -------------------------------------------------------------

  next(answer?: number) {
    this.session?.next(answer);
    this.after();
  }
  decide(choice: EncounterChoice) {
    this.session?.decide(choice);
    this.after();
  }
  say(id: RubbingId) {
    this.session?.say(id);
    this.after();
  }
  leave() {
    this.session?.leave();
    this.after();
  }
  private after() {
    this.hearCues();
    this.mirror();
  }

  // --- Settings ----------------------------------------------------------------------------

  change(change: Partial<Settings>) {
    this.settings = { ...this.settings, ...change };
    try {
      this.storage?.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // They still hold for this sitting.
    }
    this.applySettings();
    for (const listener of this.listeners) listener();
  }

  private applySettings() {
    const { quality, volume, muted, keys, sensitivity, invertY, textSize } = this.settings;
    this.audio.volumes(volume, muted);
    Object.assign(this.input, { keys, sensitivity, invertY });
    this.stage.quality(quality ?? this.chosen);
    document.documentElement.style.setProperty('--text', String(textSize));
    document.documentElement.classList.toggle('calm', this.calm);
  }

  get calm(): boolean {
    return this.settings.calm ?? this.calmSystem;
  }

  uiSound(name: 'ui_hover' | 'ui_confirm' | 'ui_back') {
    this.audio.shot(name, { mix: 'interface' });
  }

  // --- The clock ---------------------------------------------------------------------------

  private readonly loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop);
    const gap = now - this.before;
    this.before = now;
    const dt = Math.min(LONGEST, Math.max(0, gap / 1000));
    this.time += dt;
    const { session, boom } = this;
    const running = this.view.phase === 'playing' && !this.view.journal;

    if (session && boom) {
      if (running) {
        const look = this.input.takeLook(dt);
        boom.yaw += look.yaw;
        boom.pitch += look.pitch;
        boom.wanted += look.zoom;
        this.left += dt;
        while (this.left >= STEP) {
          this.left -= STEP;
          this.step(session, boom);
        }
        this.hearCues();
        this.mirror();
        if (session.played - this.savedAt > AUTOSAVE) this.save(false);
      }
      const eye = this.stage.eye();
      this.sound.live(session, eye, eye.yaw, running ? dt : 0);
    }
    this.stage.draw({
      game: session,
      boom,
      between: this.left / STEP,
      dt: running || !session ? dt : 0,
      time: this.time,
      calm: this.calm,
      shake: this.settings.shake && !this.calm,
    });
    if (this.view.phase !== 'loading') this.watchPace(gap);
  };

  private step(session: Session, boom: Boom) {
    const walking = session.scene.kind === 'walk';
    // It is always asked, because it also listens to the button that pauses.
    const wish = this.input.intent();
    const intent = walking ? wish : IDLE;
    const duelBefore = session.duel?.me.stance;
    session.tick(intent, boom.yaw, STEP);
    // Each press is used once. In a fight it waits until the body is free to obey.
    if (intent.interact) this.input.spend('interact');
    if (intent.eat) this.input.spend('eat');
    const stance = session.duel?.me.stance;
    if (stance !== duelBefore || !session.duel) {
      if (intent.attack) this.input.spend('attack');
      if (intent.dodge) this.input.spend('dodge');
    }
    follow(boom, session.me, STEP, this.valley);
    this.steer(session, boom);
  }

  /** In a fight the camera keeps both in sight, unless it is being moved. */
  private steer(session: Session, boom: Boom) {
    const foe = session.duel?.foe;
    if (!foe || foe.mood === 'fallen') return;
    const [dx, dz] = [foe.x - session.me.x, foe.z - session.me.z];
    if (Math.hypot(dx, dz) < 1.2) return;
    const to = Math.atan2(dx, -dz);
    const turn = Math.atan2(Math.sin(to - boom.yaw), Math.cos(to - boom.yaw));
    boom.yaw += turn * (1 - Math.exp(-1.6 * STEP));
  }

  private hearCues() {
    const { session } = this;
    if (!session) return;
    for (const cue of session.takeCues()) {
      this.sound.cue(cue, session);
      this.react(cue);
    }
  }

  private react(cue: Cue) {
    if (cue.type === 'place') {
      const text = PLACES[cue.zone];
      if (text) this.notify({ kind: 'place', text });
    } else if (cue.type === 'edge') this.notify({ kind: 'words', text: EDGE });
    else if (cue.type === 'story') {
      const { event } = cue;
      if (event.type === 'rubbed') this.notify({ kind: 'rubbed' });
      else if (event.type === 'loaf_taken') this.notify({ kind: 'gotBread' });
      else if (event.type === 'stone_taken') this.notify({ kind: 'gotStone' });
      else if (event.type === 'loaf_eaten') this.notify({ kind: 'eaten' });
      // What matters is kept as soon as it can be.
      if (event.type !== 'hurt') this.savedAt = -Infinity;
    }
  }

  /** Copies to the screens what they show of the game. */
  private mirror() {
    const { session } = this;
    if (!session) return;
    const { scene, story, duel } = session;
    const words = session.words();
    const tenth = (v: number) => Math.round(v * 50) / 50;
    const now = duel
      ? { stamina: tenth(duel.me.stamina / 100), foe: tenth(duel.foe.health / 100) }
      : null;
    const same = this.view.duel;
    const list = <T>(a: readonly T[], b: readonly T[]) =>
      a.length === b.length && a.every((v, i) => v === b[i]) ? b : a;
    const naming =
      scene.kind === 'naming'
        ? this.view.naming?.said === scene.said
          ? this.view.naming
          : { said: scene.said, order: scene.order }
        : null;
    const offer = session.offer();
    const before = this.view.offer;
    const { ended } = this.view.story;
    this.show({
      story,
      objective: objective(story),
      scene: scene.kind,
      offer:
        offer && before && offer.kind === before.kind && idOf(offer) === idOf(before)
          ? before
          : offer,
      speaker: scene.kind === 'talk' ? scene.npc : null,
      text: words.text,
      choices: list(words.choices, this.view.choices),
      encounter: list(session.encounterChoices(), this.view.encounter),
      naming,
      duel: now && same && now.stamina === same.stamina && now.foe === same.foe ? same : now,
      dark: scene.kind === 'fallen' && scene.time > 1.3,
    });
    if (this.view.phase === 'playing') this.input.listen(this.attentive);
    if (story.ended && !ended && scene.kind === 'walk') {
      this.input.listen(false);
      this.save(false);
      this.show({ phase: 'ending', played: session.played });
    }
  }

  probe(): Probe {
    const { session, boom } = this;
    if (!session || !boom) throw new Error('Nobody is playing');
    const { me, story, duel } = session;
    return {
      me: { x: me.x, z: me.z, yaw: me.yaw },
      camera: { yaw: boom.yaw },
      scene: session.scene.kind,
      offer: session.offer()?.kind ?? null,
      objective: objective(story),
      fate: story.sentinel,
      stone: session.stone,
      health: story.health,
      ending: this.view.phase === 'ending',
      duel: duel && {
        x: duel.foe.x,
        z: duel.foe.z,
        mood: duel.foe.mood,
        time: duel.foe.time,
        blow: duel.foe.blow,
      },
      stats: this.stage.stats(),
    };
  }

  // --- Saving ------------------------------------------------------------------------------

  private save(tell: boolean) {
    const { session } = this;
    if (!session) return;
    this.savedAt = session.played;
    const kept = this.storage !== null && store(this.storage, session.record());
    if (kept && this.storage) {
      this.saved = load(this.storage);
      if (tell) this.notify({ kind: 'saved' });
    } else if (!this.warned) {
      this.warned = true;
      this.notify({ kind: 'unsaved' });
    }
  }
  private warned = false;

  private read(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  // --- Quality -----------------------------------------------------------------------------

  /** With automatic quality, it steps down when the machine cannot keep up. Never back up. */
  private watchPace(gap: number) {
    if (this.settings.quality !== null || document.hidden || gap > 250) return;
    this.pace.push(gap);
    if (this.pace.length < 240) return;
    const sorted = [...this.pace].sort((a, b) => a - b);
    this.pace.length = 0;
    const usual = sorted[Math.floor(sorted.length * 0.6)]!;
    if (usual > 24 && this.chosen !== 'low') {
      this.chosen = this.chosen === 'high' ? 'normal' : 'low';
      this.stage.quality(this.chosen);
    }
  }
}

const idOf = (thing: Thing) => ('id' in thing ? thing.id : '');
export const healthShare = (story: Story) => story.health / FULL_HEALTH;
