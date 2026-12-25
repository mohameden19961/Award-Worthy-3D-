let pending: Promise<typeof import('@dimforge/rapier3d-compat')> | null = null;

/**
 * Loads and starts the Rapier WASM module, once for the whole site. Starting it twice would
 * replace the engine under worlds that already exist, so everything goes through here.
 */
export function preloadRapier() {
  pending ??= import('@dimforge/rapier3d-compat')
    .then(async (module) => {
      await module.init();
      return module;
    })
    .catch((error: unknown) => {
      pending = null; // Let the next caller try again.
      throw error;
    });
  return pending;
}
