/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { pages } from './scripts/pages.ts';
import { rapierWasm } from './scripts/rapier-wasm.ts';
import vercel from './vercel.json' with { type: 'json' };

/** `npm run preview` sends the same security headers as the real host, so tests run under them. */
const everywhere = vercel.headers.find((rule) => rule.source === '/(.*)')?.headers ?? [];
const headers = Object.fromEntries(everywhere.map(({ key, value }) => [key, value]));

export default defineConfig({
  plugins: [react(), rapierWasm(), pages()],
  preview: { headers },
  test: { include: ['tests/**/*.test.{ts,tsx}'] },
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
    // Fonts stay files. Embedded, every visitor would download alphabets no page uses.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
});
