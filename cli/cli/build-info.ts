// Build-time facts for code that runs outside SvelteKit's module graph
// (server.ts, docs.ts, validate.ts, index.ts).
//
// These are the defaults for source runs. The adapter overwrites this file in
// its build copy of the CLI template (see writeBuildInfo in adapter/index.js),
// so the compiled binary carries the values it was built with.

/** `kit.paths.base`: `''` for root builds, otherwise e.g. `/reports`. */
export const BASE_PATH: string = '';

/** True when the bundle was built in unpacked mode (container image). */
export const UNPACKED: boolean = false;
