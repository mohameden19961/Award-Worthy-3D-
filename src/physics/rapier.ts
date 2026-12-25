let pending: Promise<typeof import('@dimforge/rapier3d-compat')> | null = null;

/** Loads and compiles the Rapier WASM module once, for headless use and for warm-up. */
export function preloadRapier() {
  pending ??= import('@dimforge/rapier3d-compat').then(async (module) => {
    await module.init();
    return module;
  });
  return pending;
}
