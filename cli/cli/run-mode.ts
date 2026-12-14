import path from 'node:path';
import { UNPACKED } from './build-info.ts';

/**
 * True when running from source (`bun cli/index.ts`), where there is no built
 * SvelteKit server and `serve` is refused. The compiled binary has
 * process.execPath pointing at itself. The unpacked bundle (container image)
 * also runs under the bun runtime, but it is a build, so the build-time
 * UNPACKED marker says so.
 */
export function isSourceRun(): boolean {
	return !UNPACKED && path.basename(process.execPath).startsWith('bun');
}
