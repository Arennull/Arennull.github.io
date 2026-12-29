import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/** Any Chromium that Playwright left installed, when the exact one is not there. */
const chromium = ['1260', '1255', '1243']
  .map(
    (build) =>
      `${process.env.LOCALAPPDATA}/ms-playwright/chromium-${build}/chrome-win64/chrome.exe`,
  )
  .find((path) => existsSync(path));
/** Out of sight, so that whoever uses the computer and the player do not get in each other's way. */
const headless = Boolean(process.env.E2E_HEADLESS);
const desktop = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };

export default defineConfig({
  testDir: 'e2e',
  // One at a time: they share the graphics card.
  workers: 1,
  timeout: 15 * 60_000,
  reporter: 'line',
  outputDir: '.cache/e2e',
  use: {
    baseURL: 'http://localhost:4319',
    screenshot: 'only-on-failure',
    locale: 'es-ES',
    actionTimeout: 10_000,
  },
  webServer: {
    // Always what the code says now, unless someone asks for what is already being served.
    command: 'npm run build && npx vite preview --port 4319 --strictPort',
    port: 4319,
    reuseExistingServer: Boolean(process.env.E2E_REUSE),
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...desktop,
        headless,
        launchOptions: {
          executablePath: chromium,
          args: [
            '--ignore-gpu-blocklist',
            '--use-angle=d3d11',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding',
          ],
        },
      },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], ...desktop, headless } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], ...desktop, headless } },
  ],
});
