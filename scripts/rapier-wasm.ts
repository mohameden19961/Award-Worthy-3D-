import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Ships Rapier's WebAssembly as a file of its own.
 *
 * The package embeds it in JavaScript as base64 text, which adds a third to its size, has to
 * be parsed as source code and then decoded. As a real .wasm file the browser compiles it
 * while it downloads. The same bytes sit next to the module, and the build stops if they ever
 * differ from the embedded ones, so an upgrade cannot pair new code with an old engine.
 */
export function rapierWasm(): Plugin {
  return {
    name: 'rapier-wasm',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!file.endsWith('rapier3d-compat/rapier.mjs')) return null;
      const embedded = /\b\w+\.toByteArray\("([A-Za-z0-9+/=]{1000,})"\)\.buffer/;
      const match = embedded.exec(code);
      if (!match) return this.error('Rapier no longer embeds its WebAssembly the way this plugin expects.');
      const bytes = readFileSync(join(dirname(file), 'rapier_wasm3d_bg.wasm'));
      if (!bytes.equals(Buffer.from(match[1], 'base64'))) return this.error('Rapier’s .wasm file and its embedded copy differ.');
      return {
        code: `import { engineFile } from '@/physics/engineFile';\n${code.replace(match[0], '{ module_or_path: engineFile() }')}`,
        map: null,
      };
    },
  };
}
