import { describe, expect, it, vi } from 'vitest';

describe('$app/paths shim', () => {
	it('defaults to an empty base', async () => {
		const { base, resolve, asset } = await import('$app/paths');
		expect(base).toBe('');
		expect(resolve('/detail')).toBe('/detail');
		expect(asset('/logo.png')).toBe('/logo.png');
	});

	it('can be overridden with vi.mock to a /reports base', async () => {
		vi.resetModules();
		vi.doMock('$app/paths', async () =>
			(await vi.importActual<typeof import('./paths.ts')>('$app/paths')).createPaths('/reports')
		);
		const { base, resolve, asset } = await import('$app/paths');
		expect(base).toBe('/reports');
		expect(resolve('/')).toBe('/reports/');
		expect(resolve('/detail')).toBe('/reports/detail');
		expect(asset('/logo.png')).toBe('/reports/logo.png');
		expect(() => resolve('detail')).toThrow();
		vi.doUnmock('$app/paths');
	});
});
