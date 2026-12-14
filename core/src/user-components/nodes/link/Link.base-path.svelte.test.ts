// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Link from './Link.svelte';

vi.mock('../../Renderer/renderer-context', () => ({
	getRendererContext: () => ({ context: undefined })
}));
vi.mock('$app/paths', async () =>
	(await vi.importActual<typeof import('../../../shims/paths')>('$app/paths')).createPaths(
		'/reports'
	)
);

let mounted: ReturnType<typeof mount> | undefined;
let target: HTMLElement | undefined;

afterEach(() => {
	if (mounted) unmount(mounted);
	target?.remove();
	mounted = undefined;
	target = undefined;
});

function renderLink(href: string): HTMLAnchorElement {
	target = document.createElement('div');
	document.body.appendChild(target);
	mounted = mount(Link, { target, props: { href } });
	flushSync();
	const anchor = target.querySelector('a');
	if (!anchor) throw new Error('Link did not render an anchor');
	return anchor;
}

describe('Link under base /reports (CLI, no renderer context)', () => {
	it('prefixes a root-relative link', () => {
		expect(renderLink('/detail').getAttribute('href')).toBe('/reports/detail');
	});

	it.each(['detail', '#section', '?region=QLD', '//cdn.example.com/x.png', 'https://example.com'])(
		'renders %s exactly as written',
		(href) => {
			expect(renderLink(href).getAttribute('href')).toBe(href);
		}
	);
});
