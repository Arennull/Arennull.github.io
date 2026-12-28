import { actionOf, type Action, type Keys } from '../app/settings';
import type { Intent } from '../game/session';

/** Once pressed, these are remembered until the game takes them. */
type Press = 'interact' | 'attack' | 'dodge' | 'eat';
const PRESSES: readonly Press[] = ['interact', 'attack', 'dodge', 'eat'];
const isPress = (action: Action): action is Press =>
  (PRESSES as readonly Action[]).includes(action);
/** A press is still good this long after, in seconds: just before the moment also counts. */
const FRESH = 0.18;

export interface Look {
  yaw: number;
  pitch: number;
  zoom: number;
}

/** Turns keyboard, mouse, gamepad and fingers into wishes. */
export class Input {
  keys: Keys;
  sensitivity = 1;
  invertY = false;
  /** While it is off nothing is heard and nothing is kept. */
  private on = false;
  private readonly held = new Set<string>();
  /** Bits of the buttons that are down, as the browser gives them. */
  private mouse = 0;
  private readonly presses = new Map<Press, number | null>();
  private look: Look = { yaw: 0, pitch: 0, zoom: 0 };
  private drag: { id: number; x: number; y: number } | null = null;
  /** The pointer was caught by the canvas, so it goes back there after a conversation. */
  private wasLocked = false;
  private readonly padHeld = new Set<number>();
  private readonly off = new AbortController();
  /** Buttons that belong to the screens and not to the walk. */
  onJournal: () => void = () => {};
  onPause: () => void = () => {};

  constructor(
    private readonly canvas: HTMLCanvasElement,
    keys: Keys,
  ) {
    this.keys = keys;
    const { signal } = this.off;
    addEventListener('keydown', this.keyDown, { signal });
    addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
    addEventListener('blur', () => this.forget(), { signal });
    canvas.addEventListener('pointerdown', this.pointerDown, { signal });
    addEventListener('pointermove', this.pointerMove, { signal });
    addEventListener('pointerup', this.pointerUp, { signal });
    addEventListener('pointercancel', this.pointerUp, { signal });
    document.addEventListener('pointerlockchange', this.lockChanged, { signal });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.on) return;
        e.preventDefault();
        this.look.zoom += Math.sign(e.deltaY) * 0.5;
      },
      { signal, passive: false },
    );
  }

  dispose() {
    this.off.abort();
    this.release();
  }

  listen(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.forget();
    // The button that closed a conversation is still down: it must not open it again.
    this.pad()?.buttons.forEach((button, i) => button.pressed && this.padHeld.add(i));
    if (on && this.wasLocked) this.lock();
    if (!on) this.release();
  }

  private lock() {
    // Not every browser or frame allows it: dragging does the same then.
    const asked = this.canvas.requestPointerLock?.() as Promise<void> | undefined;
    asked?.catch(() => {});
  }

  /** The browser keeps Escape for itself while the pointer is caught: letting go is pausing. */
  private readonly lockChanged = () => {
    const locked = document.pointerLockElement === this.canvas;
    if (locked) this.wasLocked = true;
    else if (this.on && this.wasLocked) {
      this.wasLocked = false;
      this.onPause();
    }
  };

  private release() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private forget() {
    this.held.clear();
    this.mouse = 0;
    this.presses.clear();
    this.drag = null;
    this.look = { yaw: 0, pitch: 0, zoom: 0 };
  }

  private press(action: Press) {
    this.presses.set(action, null);
  }

  private readonly keyDown = (e: KeyboardEvent) => {
    if (!this.on || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, select, button, dialog'))
      return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) this.onPause();
      return;
    }
    const action = actionOf(this.keys, e.code);
    if (!action) return;
    e.preventDefault();
    if (e.repeat) return;
    this.held.add(e.code);
    if (action === 'journal') this.onJournal();
    else if (isPress(action)) this.press(action);
  };

  private readonly pointerDown = (e: PointerEvent) => {
    if (!this.on) return;
    this.canvas.focus({ preventScroll: true });
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement !== this.canvas) this.lock();
      this.clicks(e);
    }
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  private readonly pointerMove = (e: PointerEvent) => {
    if (!this.on) return;
    this.clicks(e);
    let dx: number;
    let dy: number;
    if (document.pointerLockElement === this.canvas) [dx, dy] = [e.movementX, e.movementY];
    else if (this.drag?.id === e.pointerId) {
      [dx, dy] = [e.clientX - this.drag.x, e.clientY - this.drag.y];
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else return;
    // Some systems report one absurd jump when the pointer is caught.
    if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
    this.turn(dx * 0.0024, dy * 0.0021);
  };

  /** While a button is down, the others only show as movement. */
  private clicks(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    const fresh = e.buttons & ~this.mouse;
    this.mouse = e.buttons;
    if (fresh & LEFT && document.pointerLockElement === this.canvas) this.press('attack');
  }

  private readonly pointerUp = (e: PointerEvent) => {
    this.clicks(e);
    if (this.drag?.id === e.pointerId) this.drag = null;
  };

  private turn(yaw: number, pitch: number) {
    this.look.yaw += yaw * this.sensitivity;
    this.look.pitch += pitch * this.sensitivity * (this.invertY ? -1 : 1);
  }

  private holds(action: Action): boolean {
    for (const code of this.held) if (actionOf(this.keys, code) === action) return true;
    return false;
  }

  /** How the camera has been turned since the last time it was asked. */
  takeLook(dt: number): Look {
    const pad = this.pad();
    if (pad) {
      this.turn(dead(pad.axes[2]) * 2.7 * dt, dead(pad.axes[3]) * 1.9 * dt);
    }
    const look = this.look;
    this.look = { yaw: 0, pitch: 0, zoom: 0 };
    return look;
  }

  private pad(): Gamepad | null {
    return this.on ? gamepad() : null;
  }

  private readPad(pad: Gamepad) {
    const map: [number, () => void][] = [
      [0, () => this.press('interact')],
      [1, () => this.press('dodge')],
      [2, () => this.press('attack')],
      [3, () => this.press('eat')],
      [8, () => this.onJournal()],
      [9, () => this.onPause()],
    ];
    for (const [button, act] of map) {
      const down = pad.buttons[button]?.pressed ?? false;
      if (down && !this.padHeld.has(button)) act();
      if (down) this.padHeld.add(button);
      else this.padHeld.delete(button);
    }
  }

  /** What is wanted now. A press counts only once: `spend` it with the first step that uses it. */
  intent(): Intent {
    const pad = this.pad();
    if (pad) this.readPad(pad);
    const now = performance.now();
    // It gets old from when it is first looked at: a slow picture must not lose a press.
    const fresh = (action: Press) => {
      if (this.presses.get(action) === null) this.presses.set(action, now);
      return now - (this.presses.get(action) ?? -Infinity) < FRESH * 1000;
    };
    const key = (action: Action) => (this.holds(action) ? 1 : 0);
    const x = key('right') - key('left') + dead(pad?.axes[0]);
    const y = key('forward') - key('back') - dead(pad?.axes[1]);
    const far = Math.max(1, Math.hypot(x, y));
    return {
      x: x / far,
      y: y / far,
      run:
        this.holds('run') ||
        (pad?.buttons[10]?.pressed ?? false) ||
        (pad?.buttons[7]?.value ?? 0) > 0.4,
      stroll: false,
      block:
        this.holds('block') || (this.mouse & RIGHT) !== 0 || (pad?.buttons[4]?.pressed ?? false),
      attack: fresh('attack'),
      dodge: fresh('dodge'),
      interact: fresh('interact'),
      eat: fresh('eat'),
    };
  }

  spend(action: Press) {
    this.presses.delete(action);
  }
}

const [LEFT, RIGHT] = [1, 2];

/** The gamepad in use. Some browsers have none, nor the way to ask. */
export const gamepad = (): Gamepad | null =>
  navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? null;

const dead = (v: number | undefined) =>
  v === undefined || Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84;
