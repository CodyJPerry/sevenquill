import { defineConfig } from '@playwright/test';

const PORT = 5188;
/** Set SITE to test a deployed copy instead of starting one here. */
const site = process.env.SITE;

export default defineConfig({
  testDir: 'tests/browser',
  use: { baseURL: site ?? `http://localhost:${PORT}`, actionTimeout: 5_000 },
  projects: [
    { name: 'chromium' },
    // Each browser seals and draws a frame in its own way, so the escape tests and a visitor's whole journey run in all three.
    { name: 'firefox', testMatch: /(sealed-frame|first-visit|finish)\.spec\.ts/, use: { browserName: 'firefox' } },
    { name: 'webkit', testMatch: /(sealed-frame|first-visit|finish)\.spec\.ts/, use: { browserName: 'webkit' } },
  ],
  webServer: site ? undefined : { command: `npm run dev -- --port ${PORT} --strictPort`, port: PORT, timeout: 60_000 },
});
