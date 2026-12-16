import { describe, expect, it, vi } from 'vitest';

type PathsShim = typeof import('./paths');

// `$app/paths` type-checks against SvelteKit's own declarations; at test time
// it is this shim, so read it through the shim's type.
const loadPaths = async () => (await import('$app/paths')) as unknown as PathsShim;

describe('$app/paths shim', () => {
	it('defaults to an empty base', async () => {
		const { base, resolve, asset } = await loadPaths();
		expect(base).toBe('');
		expect(resolve('/detail')).toBe('/detail');
		expect(asset('/logo.png')).toBe('/logo.png');
	});

	it('can be overridden with vi.mock to a /reports base', async () => {
		vi.resetModules();
		vi.doMock('$app/paths', async () =>
			(await vi.importActual<PathsShim>('$app/paths')).createPaths('/reports')
		);
		const { base, resolve, asset } = await loadPaths();
		expect(base).toBe('/reports');
		expect(resolve('/')).toBe('/reports/');
		expect(resolve('/detail')).toBe('/reports/detail');
		expect(asset('/logo.png')).toBe('/reports/logo.png');
		expect(() => resolve('detail')).toThrow();
		vi.doUnmock('$app/paths');
	});
});
