// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SANDBOX_RUNTIME_PATH as ECHART } from '../tags/custom_echart/sandbox/sandbox-srcdoc';
import { SANDBOX_RUNTIME_PATH as HTML } from '../tags/html/sandbox/sandbox-srcdoc';
import { SANDBOX_RUNTIME_PATH as MAP } from '../tags/custom_map/sandbox/sandbox-srcdoc';

type PathsShim = typeof import('../../shims/paths');

async function load(base: '' | '/reports') {
	vi.resetModules();
	vi.doMock('$app/paths', async () =>
		(await vi.importActual<PathsShim>('$app/paths')).createPaths(base)
	);
	return (await import('./runtime-url')).sandboxRuntimeUrl;
}

afterEach(() => vi.doUnmock('$app/paths'));

describe('sandboxRuntimeUrl', () => {
	it.each([ECHART, HTML, MAP])('puts %s under the base', async (path) => {
		const url = await load('/reports');
		expect(url(path, 3)).toBe(`${window.location.origin}/reports${path}?v=3`);
	});

	it('is unchanged at root', async () => {
		const url = await load('');
		expect(url(ECHART, 3)).toBe(`${window.location.origin}/sandbox/echart-runtime.js?v=3`);
	});
});
