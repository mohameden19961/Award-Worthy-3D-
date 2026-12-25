import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Relative base lets the build run from any folder or static host.
  base: process.env.VITE_BASE ?? '/',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: ['three', 'react', 'react-dom'],
  },
  build: {
    target: 'es2022',
    // Three.js and the Rapier WASM payload are legitimately large. Both are
    // isolated in their own lazily loaded chunks.
    chunkSizeWarningLimit: 2600,
  },
});
