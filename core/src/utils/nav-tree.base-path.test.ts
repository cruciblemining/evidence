// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { buildNavTreeFromFlat, type FlatNavItem } from './nav-tree';
import PageNavTree from '../viewer-components/PageNavTree.svelte';

vi.mock('$app/paths', async () =>
	(await vi.importActual<typeof import('../shims/paths')>('$app/paths')).createPaths('/reports')
);

const items: FlatNavItem[] = [
	{ name: 'home', slug: 'home', isHome: true },
	{ name: 'detail', slug: 'detail', isHome: false },
	{ name: 'margins', slug: 'finance/margins', isHome: false }
];

globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
} as unknown as typeof ResizeObserver;

let mounted: ReturnType<typeof mount> | undefined;
let target: HTMLElement | undefined;

afterEach(() => {
	if (mounted) unmount(mounted);
	target?.remove();
	mounted = undefined;
	target = undefined;
});

describe('buildNavTreeFromFlat under base /reports', () => {
	it('prefixes every href with the base', () => {
		const tree = buildNavTreeFromFlat(items);
		expect(tree.rootPages.map((p) => p.href)).toEqual(['/reports/', '/reports/detail']);
		expect(tree.directories[0].pages.map((p) => p.href)).toEqual(['/reports/finance/margins']);
	});
});

describe('PageNavTree under base /reports', () => {
	function activeHrefs(currentPath: string): string[] {
		target = document.createElement('div');
		document.body.appendChild(target);
		mounted = mount(PageNavTree, {
			target,
			props: { tree: buildNavTreeFromFlat(items), currentPath }
		});
		flushSync();
		return [...target.querySelectorAll('[data-active="true"]')].map(
			(el) => (el.closest('a') ?? el.querySelector('a') ?? el).getAttribute('href') ?? ''
		);
	}

	it('marks /reports/detail active', () => {
		expect(activeHrefs('/reports/detail')).toEqual(['/reports/detail']);
	});

	it('marks the home page active at /reports/', () => {
		expect(activeHrefs('/reports/')).toEqual(['/reports/']);
	});
});
