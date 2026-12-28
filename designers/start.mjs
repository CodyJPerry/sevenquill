// Starts the designers' private screens on this computer: npm run designers
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const at = path => fileURLToPath(new URL(path, import.meta.url));
const shared = { configFile: false, publicDir: false, logLevel: 'error' };
await build({ ...shared, root: at('.'), ssr: { noExternal: true, external: ['@playwright/test'] }, build: { ssr: 'server.ts', outDir: 'dist', emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'server.mjs' } } } });
await build({ ...shared, root: at('./screens'), plugins: [react()], build: { outDir: '../dist/screens', emptyOutDir: true } });
await import('./dist/server.mjs');
