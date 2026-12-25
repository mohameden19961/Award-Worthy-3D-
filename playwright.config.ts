import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);
const ci = !!process.env.CI;

/**
 * Browser tests run against the production build, under the production security headers.
 * Scenes are drawn by the processor, so results do not depend on the machine's graphics.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: ci ? 2 : 3,
  timeout: 90_000,
  // Machines smooth the edges of letters differently, so pictures may differ that much and no more.
  expect: { timeout: ci ? 20_000 : 10_000, toHaveScreenshot: { threshold: 0.3, maxDiffPixelRatio: 0.03, animations: 'disabled' } },
  snapshotPathTemplate: '{testDir}/pictures/{arg}-{projectName}{ext}',
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: ci ? 'retain-on-failure' : 'off',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }, testIgnore: /phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'], deviceScaleFactor: 1 }, testMatch: /(phone|pages|pictures)\.spec/ },
  ],
  webServer: { command: `node node_modules/vite/bin/vite.js preview --port ${port} --strictPort`, port, reuseExistingServer: false },
});
