type Rapier = typeof import('@dimforge/rapier3d-compat');

let pending: Promise<Rapier> | null = null;
let failed = false;

/**
 * Loads and starts the Rapier WASM module, once for the whole site. Starting it twice would
 * replace the engine under worlds that already exist, so everything goes through here.
 *
 * A failure is remembered. React asks again for the promise it was waiting for, and a fresh
 * one each time would mean asking the server without end.
 */
export function preloadRapier(): Promise<Rapier> {
  pending ??= import('@dimforge/rapier3d-compat')
    .then(async (module) => {
      await module.init();
      return module;
    })
    .catch((error: unknown) => {
      failed = true;
      throw error;
    });
  return pending;
}

/** The same, but starts over after a failure. For when a person asks for another try. */
export function retryRapier(): Promise<Rapier> {
  if (failed) {
    failed = false;
    pending = null;
  }
  return preloadRapier();
}
