import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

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

export default defineConfig({
  plugins: [react(), cloudflare(), securityHeaders],
  // Otherwise Vite also scans the prototype's HTML in docs/.
  optimizeDeps: { entries: ['index.html'] },
});
