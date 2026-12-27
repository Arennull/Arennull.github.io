import { expect, test } from '@playwright/test';
import { Player } from './player';

const SETTINGS = 'arennull.game.settings.v1';
const SAVE = 'arennull.game.save.v1';

test('los menús se recorren con flechas y los ajustes se conservan', async ({ page }) => {
  const p = new Player(page);
  await p.open();
  const press = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  await expect(page.getByRole('button', { name: 'Nueva partida' })).toBeFocused();
  await press('ArrowDown', 'Enter');
  const sheet = page.getByRole('dialog', { name: 'Ajustes' });
  await expect(sheet).toBeVisible();

  await sheet.getByRole('radio', { name: 'Alta' }).click();
  await sheet.getByRole('slider').first().focus();
  await press('Home');
  await sheet.locator('.keys button').first().click();
  await press('i');
  await expect(sheet.locator('#now-forward')).toHaveText('I');
  await press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: 'Ajustes' })).toBeFocused();

  await p.open();
  const kept = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SETTINGS))!);
  expect(kept.quality).toBe('high');
  expect(kept.volume.master).toBe(0);
  expect(kept.keys.forward).toBe('KeyI');
  await press('Enter');
  const from = (await p.look()).me;
  await page.keyboard.down('i');
  await page.waitForTimeout(900);
  await page.keyboard.up('i');
  const to = (await p.look()).me;
  expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(1.5);

  // Every quality draws, changing it while playing.
  await press('Escape', 'ArrowDown', 'Enter');
  for (const quality of ['Ligera', 'Normal', 'Alta', 'Automática']) {
    await page.getByRole('radio', { name: quality }).click();
    await page.waitForTimeout(250);
    expect((await p.look()).stats.calls).toBeGreaterThan(50);
  }
  expect(p.problems).toEqual([]);
  expect(p.outside).toEqual([]);
});

test('un guardado dañado se aparta y se avisa', async ({ page }) => {
  const p = new Player(page);
  await page.addInitScript((key) => localStorage.setItem(key, '{"version":1,"stor'), SAVE);
  await p.open();
  await expect(page.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
  await expect(page.locator('.title [role="status"]')).toBeVisible();
  expect(p.problems).toEqual([]);
});

test('sin WebGL lo dice y no se queda cargando', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/es/');
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 });
});

test('si faltan archivos se puede reintentar', async ({ page }) => {
  await page.route('**/structures.glb', (route) => route.abort());
  await page.goto('/es/');
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 30_000 });
  await page.unroute('**/structures.glb');
  await page.getByRole('button').click();
  await expect(page.getByRole('button', { name: 'Nueva partida' })).toBeVisible({
    timeout: 60_000,
  });
});

test('en una pantalla estrecha y con movimiento reducido', async ({ page }) => {
  const p = new Player(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await p.open('/?test');
  await expect(page.locator('html')).toHaveClass(/calm/);
  await page.keyboard.press('Enter');
  for (const path of ['menu', 'journal']) {
    await page.keyboard.press(path === 'menu' ? 'Escape' : 'j');
    await expect(page.getByRole('dialog')).toBeVisible();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(390);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }
  expect(p.problems).toEqual([]);
});

test('sin almacenamiento se juega igual', async ({ page }) => {
  const p = new Player(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
  });
  await p.open();
  await page.keyboard.press('Enter');
  await expect(page.locator('.title')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toBeVisible();
  expect(p.problems).toEqual([]);
});

test('al perder el foco se para y no queda ninguna tecla pulsada', async ({ page }) => {
  const p = new Player(page);
  await p.open();
  await page.keyboard.press('Enter');
  await page.keyboard.down('w');
  await page.waitForTimeout(700);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.pause')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pause')).toBeHidden();
  await page.waitForTimeout(400);
  const from = (await p.look()).me;
  await page.waitForTimeout(900);
  const to = (await p.look()).me;
  expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThan(0.05);
  await page.keyboard.up('w');
  expect(p.problems).toEqual([]);
});
