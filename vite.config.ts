import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { rapierWasm } from './scripts/rapier-wasm';

export default defineConfig({
  plugins: [react(), rapierWasm()],
  // Relative base lets the build run from any folder or static host.
  base: process.env.VITE_BASE ?? '/',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: ['three', 'react', 'react-dom'],
  },
  build: {
    target: 'es2022',
    // Three.js with React Three Fiber is one large chunk. It loads with the first 3D scene.
    chunkSizeWarningLimit: 1000,
  },
});
