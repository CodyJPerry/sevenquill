import { defineConfig } from '@playwright/test';

const PORT = 5188;

export default defineConfig({
  testDir: 'tests/browser',
  use: { baseURL: `http://localhost:${PORT}`, actionTimeout: 5_000 },
  webServer: { command: `npm run dev -- --port ${PORT} --strictPort`, port: PORT, timeout: 60_000 },
});
