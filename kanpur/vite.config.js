import { defineConfig } from 'vite';
import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = p => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  base: './',
  resolve: { alias: { three: at('./vendor/three/three.module.min.js'), '@dimforge/rapier3d-compat': at('./vendor/rapier/rapier.es.js') } },
  build: { target: 'es2022' },
  // The game fetches textures and map data by path, so they are copied as they are.
  plugins: [{ name: 'copy-assets', apply: 'build', closeBundle() { cpSync(at('./assets'), at('./dist/assets'), { recursive: true }); } }],
});
