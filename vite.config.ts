import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { build, defineConfig, type Plugin } from 'vite';

/**
 * Only this site's own files may run or connect, and no address is ever passed on, because a page's link is its key.
 * Built copies only: the development server relies on inline scripts.
 */
const HEADERS = `/*
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; font-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  X-Robots-Tag: noindex
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`;
const securityHeaders: Plugin = {
  name: 'security-headers',
  apply: 'build',
  applyToEnvironment: environment => environment.name === 'client',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: '_headers', source: HEADERS });
  },
};

/** Packs the sealed frame's script into one piece of text, so the frame's page never has to load a file. */
const FRAME_SCRIPT = 'virtual:frame-script';
const frameScript: Plugin = {
  name: 'frame-script',
  resolveId: id => (id === FRAME_SCRIPT ? `\0${FRAME_SCRIPT}` : undefined),
  async load(id) {
    if (id !== `\0${FRAME_SCRIPT}`) return;
    const built = await build({ configFile: false, logLevel: 'warn', publicDir: false, build: { write: false, lib: { entry: 'src/frame/main.ts', formats: ['iife'], name: 'sevenquillFrame' } } });
    const output = Array.isArray(built) ? built[0] : built;
    if (!output || !('output' in output)) throw new Error('The frame script wasn’t built.');
    const [chunk] = output.output;
    for (const file of chunk.moduleIds) this.addWatchFile(file);
    return `export default ${JSON.stringify(chunk.code)}`;
  },
};

export default defineConfig({
  plugins: [react(), frameScript, cloudflare(), securityHeaders],
  // Otherwise Vite also scans the prototype's HTML in docs/.
  optimizeDeps: { entries: ['index.html'] },
});
