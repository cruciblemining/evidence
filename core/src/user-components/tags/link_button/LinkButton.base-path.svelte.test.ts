// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import LinkButton from './LinkButton.svelte';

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

function renderLinkButton(url: string): HTMLAnchorElement {
	target = document.createElement('div');
	document.body.appendChild(target);
	mounted = mount(LinkButton, {
		target,
		props: { url, title: 'Details', variant: 'default', new_tab: false }
	});
	flushSync();
	const anchor = target.querySelector('a');
	if (!anchor) throw new Error('LinkButton did not render an anchor');
	return anchor;
}

describe('LinkButton under base /reports (CLI, no renderer context)', () => {
	it('prefixes a root-relative URL', () => {
		expect(renderLinkButton('/detail').getAttribute('href')).toBe('/reports/detail');
	});

	it.each(['#details', '?view=table', '//example.com/details', 'https://evidence.dev/docs'])(
		'leaves %s unchanged',
		(url) => {
			expect(renderLinkButton(url).getAttribute('href')).toBe(url);
		}
	);
});
