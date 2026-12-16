// @vitest-environment jsdom
// The CLI renders with no renderer context, so author links reach the
// fallthrough of transformInternalLink. Under a base path they gain the base.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeCurrentSearchParams, transformInternalLink } from './transform-internal-link';

vi.mock('$app/paths', async () =>
	(await vi.importActual<typeof import('../../shims/paths')>('$app/paths')).createPaths('/reports')
);

afterEach(() => {
	window.history.replaceState(null, '', '/');
});

describe('transformInternalLink with no context under base /reports', () => {
	it('prefixes a markdown link', () => {
		expect(transformInternalLink('/detail', undefined, {})).toBe('/reports/detail');
	});

	it('prefixes a table link column / link_button href (no project slug)', () => {
		expect(
			transformInternalLink('/detail', undefined, {}, { hrefIncludesProjectSlug: false })
		).toBe('/reports/detail');
	});

	it('does not detect an existing base prefix', () => {
		expect(transformInternalLink('/reports/q3', undefined, {})).toBe('/reports/reports/q3');
	});

	it.each(['detail', '#section', '?region=QLD', '//cdn.example.com/x.png', 'https://example.com'])(
		'leaves %s unchanged',
		(href) => {
			expect(transformInternalLink(href, undefined, {})).toBe(href);
		}
	);

	it('still rewrites unsafe URLs', () => {
		expect(transformInternalLink('javascript:alert(1)', undefined, {})).toBe('about:blank');
	});

	it('html evidence.navigate / new-tab: merges current filter params after prefixing', () => {
		window.history.replaceState(null, '', '/reports/home?region=QLD');
		const transformed = transformInternalLink('/detail', undefined, {});
		expect(mergeCurrentSearchParams(transformed)).toBe('/reports/detail?region=QLD');
	});

	it('leaves Studio contexts untouched', () => {
		expect(transformInternalLink('/project/report', 'published', { organizationId: 'org' })).toBe(
			'/org/project/report'
		);
	});
});
