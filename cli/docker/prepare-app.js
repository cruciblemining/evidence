// Container start-up step for the evidence-serve image (Dockerfile.source).
//
// The image's app is built once with a sentinel base path. On every start this
// copies the pristine bundle to a writable directory and replaces the sentinel
// with EVIDENCE_BASE_PATH (empty for root), so one image serves any prefix and
// a restart with a new value starts from a clean copy. The root filesystem can
// stay read-only: only the destination (default under /tmp) is written.
//
// Usage: bun prepare-app.js <pristine-dir> <dest-dir>

import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { normaliseBasePath } from '../cli/base-path.js';

/** Base path the image's app is built with. URL-safe, so never percent-encoded. */
export const SENTINEL = '/__evidence_base_path__';
// SvelteKit also writes the base without its leading slash (the manifest's
// appPath, `__evidence_base_path__/_app`).
const BARE_SENTINEL = `${SENTINEL.slice(1)}/`;

/** @param {string} content @param {string} base */
export function rewrite(content, base) {
	return content
		.replaceAll(SENTINEL, base)
		.replaceAll(BARE_SENTINEL, base ? `${base.slice(1)}/` : '');
}

const TEXT_EXTENSIONS = new Set(['.js', '.mjs', '.css', '.html', '.json', '.map']);

/** @param {string} dir @returns {AsyncGenerator<string>} */
async function* walk(dir) {
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) yield* walk(full);
		else if (entry.isFile()) yield full;
	}
}

/**
 * @param {{ src: string, dest: string, value: string | undefined }} opts
 * @returns {Promise<{ base: string, rewritten: number }>}
 */
export async function prepareApp({ src, dest, value }) {
	const base = normaliseBasePath(value);
	await rm(dest, { recursive: true, force: true });
	await cp(src, dest, { recursive: true });

	let rewritten = 0;
	for await (const file of walk(dest)) {
		if (!TEXT_EXTENSIONS.has(extname(file).toLowerCase())) continue;
		const content = await readFile(file, 'utf8');
		if (!content.includes(SENTINEL.slice(1))) continue;
		await writeFile(file, rewrite(content, base));
		rewritten++;
	}
	return { base, rewritten };
}

if (import.meta.main) {
	const [src, dest] = process.argv.slice(2);
	if (!src || !dest) {
		console.error('Usage: prepare-app.js <pristine-dir> <dest-dir>');
		process.exit(2);
	}
	try {
		const { base } = await prepareApp({ src, dest, value: process.env.EVIDENCE_BASE_PATH });
		console.log(`  Base path: ${base || '/'}`);
	} catch (err) {
		console.error(`  ✗ ${err instanceof Error ? err.message : err}`);
		process.exit(1);
	}
}
