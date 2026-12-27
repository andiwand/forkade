import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';

/** Small copies next to the files, once at build time, so the server only has to send them. */
const pack: Plugin = {
  name: 'pack',
  apply: 'build',
  closeBundle() {
    const dist = join(import.meta.dirname, 'dist');
    for (const f of readdirSync(dist, { recursive: true, encoding: 'utf8' })) {
      if (!/\.(html|js|css|svg|ttf|wasm|webmanifest)$/.test(f)) continue;
      const data = readFileSync(join(dist, f));
      if (data.length < 1500) continue;
      writeFileSync(join(dist, f + '.br'), brotliCompressSync(data));
      writeFileSync(join(dist, f + '.gz'), gzipSync(data, { level: 9 }));
    }
  },
};

// `npm run dev:web` serves the web app with hot reload, against a server on :8090.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [svelte(), pack],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 8000, target: 'es2023' },
  server: {
    fs: { allow: ['..'] },
    proxy: { '/api': 'http://localhost:8090', '/ws': { target: 'ws://localhost:8090', ws: true }, '/watch': { target: 'ws://localhost:8090', ws: true } },
  },
});
