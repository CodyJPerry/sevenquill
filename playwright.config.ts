import { defineConfig } from '@playwright/test';

const PORT = 5188;
/** Set SITE to test a deployed copy instead of starting one here. */
const site = process.env.SITE;

export default defineConfig({
  testDir: 'tests/browser',
  use: { baseURL: site ?? `http://localhost:${PORT}`, actionTimeout: 5_000 },
  webServer: site ? undefined : { command: `npm run dev -- --port ${PORT} --strictPort`, port: PORT, timeout: 60_000 },
});
