// @vitest-environment jsdom
// Every tag that takes an author asset URL, under a root build and base /reports.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount, type Component } from 'svelte';
import Markdoc from '@markdoc/markdoc';
import IFrame from '../user-components/tags/iframe/IFrame.svelte';
import Audio from '../user-components/tags/audio/Audio.svelte';
import FileAttachment from '../user-components/tags/file/FileAttachment.svelte';
import { expandImageUrl } from '../user-components/tags/image/image-url';
import { imageSchema } from '../markdoc/imageSchema';

// Mutable base so one file covers both builds; the getter is read on every
// access, like SvelteKit's live `base` binding.
const paths = vi.hoisted(() => ({ base: '' as '' | '/reports' }));
vi.mock('$app/paths', () => ({
	get base() {
		return paths.base;
	},
	resolve: (p: string) => paths.base + p,
	asset: (p: string) => paths.base + p
}));

let mounted: ReturnType<typeof mount> | undefined;
let target: HTMLElement | undefined;

afterEach(() => {
	if (mounted) unmount(mounted);
	target?.remove();
	mounted = undefined;
	target = undefined;
	paths.base = '';
});

function render(component: Component<never>, props: Record<string, unknown>): HTMLElement {
	target = document.createElement('div');
	document.body.appendChild(target);
	mounted = mount(component, { target, props: props as never });
	flushSync();
	return target;
}

function markdownImageSrc(markdown: string): unknown {
	const ast = Markdoc.parse(markdown);
	const tree = Markdoc.transform(ast, { nodes: { image: imageSchema } });
	let src: unknown;
	const walk = (node: unknown) => {
		if (Markdoc.Tag.isTag(node)) {
			if (node.name === 'img') src = node.attributes.src;
			node.children.forEach(walk);
		}
	};
	walk(tree);
	return src;
}

const CASES: Array<[input: string, root: string, reports: string]> = [
	['/logo.png', '/logo.png', '/reports/logo.png'],
	['logo.png', 'logo.png', 'logo.png'],
	['https://example.com/logo.png', 'https://example.com/logo.png', 'https://example.com/logo.png'],
	['//cdn.example.com/logo.png', '//cdn.example.com/logo.png', '//cdn.example.com/logo.png']
];

describe.each([
	['root', ''],
	['/reports', '/reports']
] as const)('asset URLs, %s build', (_label, base) => {
	const expected = (root: string, reports: string) => (base ? reports : root);

	it.each(CASES)('markdown image %s', (input, root, reports) => {
		paths.base = base;
		expect(markdownImageSrc(`![logo](${input})`)).toBe(expected(root, reports));
	});

	it.each(CASES)('image tag %s', (input, root, reports) => {
		paths.base = base;
		expect(expandImageUrl(input, undefined)).toBe(expected(root, reports));
	});

	it.each(CASES)('audio tag %s', (input, root, reports) => {
		paths.base = base;
		const el = render(Audio as Component<never>, { url: input });
		expect(el.querySelector('source')?.getAttribute('src')).toBe(expected(root, reports));
	});

	it.each(CASES)('iframe tag %s', (input, root, reports) => {
		paths.base = base;
		const el = render(IFrame as Component<never>, { src: input });
		expect(el.querySelector('iframe')?.getAttribute('src')).toBe(expected(root, reports));
	});

	it.each(CASES)('file tag %s', (input, root, reports) => {
		paths.base = base;
		const el = render(FileAttachment as Component<never>, { url: input });
		expect(el.querySelector('a')?.getAttribute('href')).toBe(expected(root, reports));
	});
});

describe('image tag uploads', () => {
	it('keeps the evd_ proxy path as is under a base', () => {
		paths.base = '/reports';
		expect(expandImageUrl('evd_org/abc.png', undefined)).toBe('/upload-image/org/abc.png');
	});
});
