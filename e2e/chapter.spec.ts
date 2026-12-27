import { expect, test } from '@playwright/test';
import { ALTAR, NPCS, SENTINEL, THINGS, WORKSHOP } from '../src/world/level';
import { BRIDGE, FORK, GROVE, LOOKOUT, RUINS, VILLAGE } from '../src/world/terrain';
import { Player } from './player';

type Way = readonly (readonly [number, number])[];
const SOUTH = [BRIDGE[0], BRIDGE[1] + 14] as const;
const NORTH = [BRIDGE[0], BRIDGE[1] - 14] as const;
const GATE = [RUINS[0], RUINS[1] + 16] as const;
const UPHILL: Way = [FORK, [-3, -30], [6, -41], [2, -52], [-6, -60], GATE];
const DOWNHILL: Way = [...UPHILL].reverse();
const TO_GROVE: Way = [[-10, -21], [-24, -20], [-36, -27], GROVE];
const TO_LOOKOUT: Way = [[16, -22], [30, -19], [42, -27], [54, -24], LOOKOUT];

async function rub(p: Player, id: string) {
  const at = THINGS.find((thing) => thing.kind === 'rub' && thing.id === id)!;
  await p.go(at.x, at.z, 1.8);
  await p.use('rub');
  await p.page.waitForTimeout(2600);
}
async function finish(p: Player) {
  await p.page.waitForTimeout(3000);
  const { stone } = await p.look();
  await p.go(stone.x, stone.z, 1.6);
  await p.use('stone');
  await p.page.waitForTimeout(1300);
  await p.go(SENTINEL.x + 3.4, SENTINEL.z);
  await p.go(ALTAR[0], ALTAR[1], 2.2);
  await p.use('altar');
  await expect
    .poll(async () => (await p.look()).objective, { timeout: 30_000 })
    .toBe('return_to_mara');
  await expect.poll(async () => (await p.look()).scene, { timeout: 5000 }).toBe('ritual');
  await expect.poll(async () => (await p.look()).scene, { timeout: 30_000 }).toBe('walk');
  await p.along([SENTINEL.x + 3.4, SENTINEL.z], ...DOWNHILL, NORTH, SOUTH);
  await p.go(NPCS.mara.x, NPCS.mara.z, 2);
  await p.use('talk');
  await p.listen();
  await expect(p.page.locator('.ending')).toBeVisible();
}

test('el capítulo entero, solo con teclado, diciendo su nombre', async ({ page, context }) => {
  const p = new Player(page);
  await p.open();
  await page.waitForTimeout(500);
  // Everything is already here: from now on there is no network.
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await page.keyboard.press('Enter');

  await p.along([13, 84], [6, 74], [5, 63], VILLAGE, [0, 40], [3, 28]);
  await p.go(NPCS.mara.x, NPCS.mara.z, 2);
  await p.use('talk');
  await p.listen();
  await p.along([0, 40], [6, WORKSHOP.z], [WORKSHOP.x - 2.6, WORKSHOP.z]);
  await p.go(NPCS.edric.x, NPCS.edric.z, 1.9);
  await p.use('talk');
  await p.listen();
  await p.along([WORKSHOP.x - 2.6, WORKSHOP.z], [6, WORKSHOP.z], [0, 40], [3, 28], SOUTH);
  await rub(p, 'bridge');
  await p.along(SOUTH, NORTH, FORK, ...TO_GROVE);
  await rub(p, 'grove');
  await p.along(...[...TO_GROVE].reverse(), FORK, ...TO_LOOKOUT);
  await rub(p, 'lookout');
  await p.along(...[...TO_LOOKOUT].reverse(), ...UPHILL, [SENTINEL.x, SENTINEL.z + 5]);
  await p.go(SENTINEL.x, SENTINEL.z, 2.6);
  await p.use('sentinel');
  await p.listen('naming');
  await page.keyboard.press('2');
  await page.keyboard.press('3');
  await page.keyboard.press('1');
  await p.listen();
  await finish(p);
  expect((await p.look()).fate).toBe('named');
  expect(p.problems).toEqual([]);
  expect(p.outside).toEqual([]);
});

test('sin hablar con nadie, peleando, y con una recarga en medio', async ({ page }) => {
  const p = new Player(page);
  await p.open('/?test');
  await page.keyboard.press('Enter');
  await p.along([13, 84], [6, 74], [5, 63], VILLAGE, [0, 40], [3, 28], SOUTH, NORTH);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeVisible();
  const before = (await p.look()).me;

  await p.open('/?test');
  await page.keyboard.press('Enter');
  const after = (await p.look()).me;
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(1);

  await p.along(...UPHILL, [SENTINEL.x, SENTINEL.z + 5]);
  await p.go(SENTINEL.x, SENTINEL.z, 2.6);
  await p.use('sentinel');
  for (let i = 0; i < 8 && !(await p.look()).duel; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(80);
  }
  expect((await p.look()).duel).not.toBeNull();
  await p.fight();
  await p.listen();
  await finish(p);
  expect((await p.look()).fate).toBe('broken');
  expect(p.problems).toEqual([]);
});
