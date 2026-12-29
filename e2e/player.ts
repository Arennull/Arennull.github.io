import { expect, type Page } from '@playwright/test';
import type { Probe } from '../src/app/game';

/** The eight ways that two arrow keys can point, clockwise from straight ahead. */
const WAYS = [['w'], ['w', 'd'], ['d'], ['d', 's'], ['s'], ['s', 'a'], ['a'], ['a', 'w']] as const;
const heading = (dx: number, dz: number) => Math.atan2(dx, -dz);

/** Plays as a person would, with real keys, and only looks at the game to know where it is. */
/** Notes that Firefox writes about its own workings, whatever the page does well or badly. */
const FIREFOX_NOTES =
  /AudioContext was prevented from starting|KHR_parallel_shader_compile|incurring lazy initialization|no further warnings will be reported/;

export class Player {
  readonly problems: string[] = [];
  readonly outside: string[] = [];
  private held = new Set<string>();

  constructor(readonly page: Page) {
    page.on('console', (m) => {
      if (m.type() !== 'error' && m.type() !== 'warning') return;
      if (m.type() === 'warning' && FIREFOX_NOTES.test(m.text())) return;
      this.problems.push(m.text());
    });
    page.on('pageerror', (e) => this.problems.push(String(e)));
    page.on('request', (r) => {
      if (!/^(blob:|data:|http:\/\/localhost:4319\/)/.test(r.url())) this.outside.push(r.url());
    });
  }

  async open(path = '/es/?test') {
    await this.page.goto(path);
    await expect(this.page.locator('.title nav button').first()).toBeVisible({ timeout: 60_000 });
  }
  look(): Promise<Probe> {
    return this.page.evaluate(() => window.__game!.probe());
  }

  /** How many different colours the valley has, menus aside: a black picture has one. */
  async shades(): Promise<number> {
    const style =
      'body *:not(canvas) { visibility: hidden !important } canvas { visibility: visible !important }';
    const png = (await this.page.screenshot({ style })).toString('base64');
    return this.page.evaluate(async (data) => {
      const picture = await createImageBitmap(await (await fetch(data)).blob());
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [64, 36];
      const pen = canvas.getContext('2d')!;
      pen.drawImage(picture, 0, 0, 64, 36);
      const { data: bytes } = pen.getImageData(0, 0, 64, 36);
      const seen = new Set<number>();
      for (let i = 0; i < bytes.length; i += 4)
        seen.add(((bytes[i]! >> 3) << 10) | ((bytes[i + 1]! >> 3) << 5) | (bytes[i + 2]! >> 3));
      return seen.size;
    }, `data:image/png;base64,${png}`);
  }

  /** Straight there, for what is not about the way. */
  put(x: number, z: number, yaw = 0): Promise<void> {
    return this.page.evaluate(
      (at) => {
        Object.assign(window.__game!['session']!.me, at);
      },
      { x, z, yaw },
    );
  }

  private async hold(keys: readonly string[]) {
    for (const key of this.held)
      if (!keys.includes(key)) {
        await this.page.keyboard.up(key);
        this.held.delete(key);
      }
    for (const key of keys)
      if (!this.held.has(key)) {
        await this.page.keyboard.down(key);
        this.held.add(key);
      }
  }

  async go(x: number, z: number, near = 1.3) {
    const begun = Date.now();
    let far = Infinity;
    let better = begun;
    for (;;) {
      const { me, camera } = await this.look();
      const now = Math.hypot(x - me.x, z - me.z);
      if (now < near) break;
      if (now < far - 0.3) [far, better] = [now, Date.now()];
      if (Date.now() - better > 6000)
        throw new Error(
          `Parado en ${me.x.toFixed(1)}, ${me.z.toFixed(1)} camino de ${x}, ${z}, con ${[...this.held].join('+')}`,
        );
      const turn = heading(x - me.x, z - me.z) - camera.yaw;
      const way = WAYS[((Math.round(turn / (Math.PI / 4)) % 8) + 8) % 8]!;
      await this.hold(now > 5 ? ['Shift', ...way] : way);
      await this.page.waitForTimeout(40);
    }
    await this.hold([]);
  }
  async along(...spots: readonly (readonly [number, number])[]) {
    for (const [x, z] of spots) await this.go(x, z, 0.8);
  }

  async use(kind: string) {
    await expect.poll(async () => (await this.look()).offer, { timeout: 5000 }).toBe(kind);
    await this.page.keyboard.press('e');
    await expect.poll(async () => (await this.look()).offer, { timeout: 5000 }).toBeNull();
  }
  /** Reads everything to the end, taking always the first answer. */
  async listen(until = 'walk') {
    for (let i = 0; i < 60; i++) {
      const { scene, ending } = await this.look();
      if (scene === until || ending) return;
      await this.page.keyboard.press('Enter');
      await this.page.waitForTimeout(60);
    }
    throw new Error('La conversación no termina');
  }

  /** Waits for the blow, rolls out of it and answers. */
  async fight() {
    for (let i = 0; i < 6000; i++) {
      const { duel, me, camera, health } = await this.look();
      if (!duel) return health;
      const [dx, dz] = [duel.x - me.x, duel.z - me.z];
      const far = Math.hypot(dx, dz);
      const turn = heading(dx, dz) - camera.yaw;
      const way = WAYS[((Math.round(turn / (Math.PI / 4)) % 8) + 8) % 8]!;
      const open = duel.mood === 'recover' || duel.mood === 'stagger';
      if (duel.mood === 'windup' && duel.time > (duel.blow === 'slam' ? 1 : 0.7)) {
        await this.hold([]);
        await this.page.keyboard.press('Space');
        await this.page.waitForTimeout(200);
      } else if (open && far < 2.3) {
        await this.hold([]);
        await this.page.keyboard.press('f');
      } else if (open) await this.hold(way);
      else await this.hold([]);
      await this.page.waitForTimeout(25);
    }
    throw new Error('La pelea no termina');
  }
}
