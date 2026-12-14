/**
 * Paths shim — stands in for `$app/paths` in the vitest test environment,
 * where SvelteKit's real virtual module isn't present. In app builds,
 * `$app/paths` resolves to SvelteKit's real `resolve`/`asset`, which prefix the
 * configured `kit.paths.base`. Here the base is `''`. Tests that need a base
 * replace the module:
 *
 *   vi.mock('$app/paths', async () =>
 *     (await vi.importActual<PathsShim>('$app/paths')).createPaths('/reports'));
 *
 * (Import the actual module, not the shim file by path: the alias makes them
 * the same module id, so a path import would get the mock itself.)
 */

type Base = '' | `/${string}`;

export function createPaths(base: Base) {
	return {
		base,
		assets: '',
		resolve(path: string): string {
			if (!path.startsWith('/')) {
				throw new Error(
					`Cannot use \`resolve(...)\` with a non-absolute pathname (got "${path}").`
				);
			}
			return base + path;
		},
		asset(file: string): string {
			return base + file;
		}
	};
}

const paths = createPaths('');

export const base: Base = paths.base;
export const assets = paths.assets;
export const resolve = paths.resolve;
export const asset = paths.asset;
