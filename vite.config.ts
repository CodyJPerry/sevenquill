import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), cloudflare()],
  // Otherwise Vite also scans the prototype's HTML in docs/.
  optimizeDeps: { entries: ['index.html'] },
});
