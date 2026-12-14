import adapter from './adapter/index.js';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import path from 'path';
import { normaliseBasePath } from './cli/base-path.js';

// Optional URL prefix (e.g. /reports) for serving behind a reverse proxy at a
// sub-path. Fixed per build.
const basePath = normaliseBasePath(process.env.EVIDENCE_BASE_PATH);

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	kit: {
		adapter: adapter({
			binaryName: 'evidence',
			out: 'dist'
		}),
		// Absolute paths in every build: with the default `relative: true`,
		// resolve() returns `./x` / `../x` during SSR, which would change root
		// build hrefs and break string comparisons against page.url.pathname.
		paths: { base: /** @type {'' | `/${string}`} */ (basePath), relative: false },
		alias: {
			'@evidence/core': path.resolve('../core/src'),
			'@evidence/core/*': path.resolve('../core/src/*'),
			'$cli': path.resolve('./cli'),
			'$cli/*': path.resolve('./cli/*')
		}
	}
};

export default config;
