import { defineConfig } from 'vite';

/** Bundles the connector into one file that Node can run without this project's packages. */
export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  logLevel: 'error',
  ssr: { noExternal: true },
  build: { ssr: 'server.ts', outDir: 'dist', emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'server.mjs' } } },
});
