import url from '../../node_modules/@dimforge/rapier3d-compat/rapier_wasm3d_bg.wasm?url';

/** Downloads Rapier's WebAssembly. Only the production build uses this, see scripts/rapier-wasm.ts. */
export async function engineFile(): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The physics engine file is missing (${response.status})`);
  return response;
}
