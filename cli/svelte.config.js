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
		// Base builds use absolute paths, so `base` and resolve() match
		// page.url.pathname in SSR and on the client. Root builds keep the
		// default (relative SSR URLs, as before base-path support); code that
		// compares against the base reads it through appBase() in core.
		paths: basePath
			? { base: /** @type {`/${string}`} */ (basePath), relative: false }
			: { base: '' },
		alias: {
			'@evidence/core': path.resolve('../core/src'),
			'@evidence/core/*': path.resolve('../core/src/*'),
			'$cli': path.resolve('./cli'),
			'$cli/*': path.resolve('./cli/*')
		}
	}
};

export default config;
