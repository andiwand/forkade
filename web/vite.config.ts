import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// `npm run dev:web` serves the web app with hot reload, against a server on :8090.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [svelte()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 8000, target: 'es2023' },
  server: {
    fs: { allow: ['..'] },
    proxy: { '/api': 'http://localhost:8090', '/ws': { target: 'ws://localhost:8090', ws: true }, '/watch': { target: 'ws://localhost:8090', ws: true } },
  },
});
