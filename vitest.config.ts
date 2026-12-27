import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts so tests run in plain Node, without the Worker plugin.
export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts', 'tests/sync/**/*.test.ts'] } });
