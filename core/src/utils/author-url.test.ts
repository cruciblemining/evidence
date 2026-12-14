import { afterEach, describe, expect, it, vi } from 'vitest';

type PathsShim = typeof import('../shims/paths');

async function load(base: '' | '/reports') {
	vi.resetModules();
	vi.doMock('$app/paths', async () =>
		(await vi.importActual<PathsShim>('$app/paths')).createPaths(base)
	);
	return import('./author-url');
}

afterEach(() => {
	vi.doUnmock('$app/paths');
});

const UNTOUCHED = [
	'detail',
	'./detail',
	'../detail',
	'#section',
	'?region=QLD',
	'//cdn.example.com/x.png',
	'https://example.com',
	'mailto:a@example.com',
	''
];

describe('resolveAuthorUrl, base /reports', () => {
	it.each([
		['/detail', '/reports/detail'],
		['/', '/reports/'],
		['/logo.png', '/reports/logo.png'],
		['/detail?region=QLD#top', '/reports/detail?region=QLD#top'],
		['/reports/q3', '/reports/reports/q3'],
		['/a//b', '/reports/a//b'],
		['/[slug]', '/reports/[slug]']
	])('prefixes %s as %s', async (input, expected) => {
		const { resolveAuthorUrl } = await load('/reports');
		expect(resolveAuthorUrl(input)).toBe(expected);
	});

	it.each(UNTOUCHED)('leaves %j unchanged', async (input) => {
		const { resolveAuthorUrl } = await load('/reports');
		expect(resolveAuthorUrl(input)).toBe(input);
	});

	it('passes undefined through', async () => {
		const { resolveAuthorUrl } = await load('/reports');
		expect(resolveAuthorUrl(undefined)).toBeUndefined();
	});
});

describe('resolveAuthorUrl, root build', () => {
	it.each(['/detail', '/', '/logo.png', '/a//b', '/[slug]', ...UNTOUCHED])(
		'leaves %j unchanged',
		async (input) => {
			const { resolveAuthorUrl } = await load('');
			expect(resolveAuthorUrl(input)).toBe(input);
		}
	);
});
