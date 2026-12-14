import adapter from './adapter/index.js';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import path from 'path';
import { normaliseBasePath } from './cli/base-path.js';

// Optional URL prefix (e.g. /reports) for serving behind a reverse proxy at a
// sub-path. Fixed per build. Base builds use absolute paths so `base` and
// resolve() are the same string in SSR and on the client.
const basePath = normaliseBasePath(process.env.EVIDENCE_BASE_PATH);

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	kit: {
		adapter: adapter({
			binaryName: 'evidence',
			out: 'dist'
		}),
		paths: basePath ? { base: basePath, relative: false } : {},
		alias: {
			'@evidence/core': path.resolve('../core/src'),
			'@evidence/core/*': path.resolve('../core/src/*'),
			'$cli': path.resolve('./cli'),
			'$cli/*': path.resolve('./cli/*')
		}
	}
};

export default config;
