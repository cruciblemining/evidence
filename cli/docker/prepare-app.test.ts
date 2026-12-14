import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { prepareApp, rewrite, SENTINEL } from './prepare-app.js';

let root: string;
let src: string;
let dest: string;

beforeEach(async () => {
	root = await mkdtemp(path.join(tmpdir(), 'evd-prepare-'));
	src = path.join(root, 'app');
	dest = path.join(root, 'out');
	await mkdir(path.join(src, 'nested'), { recursive: true });
	await writeFile(
		path.join(src, 'index.js'),
		`const base = "${SENTINEL}"; fetch("${SENTINEL}/api/query");`
	);
	await writeFile(path.join(src, 'nested', 'app.css'), `url(${SENTINEL}/fonts/a.woff2)`);
	await writeFile(path.join(src, 'font.woff2'), `binary ${SENTINEL}`);
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

const read = (...p: string[]) => readFile(path.join(dest, ...p), 'utf8');

describe('rewrite', () => {
	const manifest = `appPath:"${SENTINEL.slice(1)}/_app",base:"${SENTINEL}"`;

	it.each([
		['', 'appPath:"_app",base:""'],
		['/reports', 'appPath:"reports/_app",base:"/reports"'],
		['/apps/bi', 'appPath:"apps/bi/_app",base:"/apps/bi"']
	])('rewrites both sentinel forms for base %j', (base, expected) => {
		expect(rewrite(manifest, base)).toBe(expected);
	});
});

describe('prepareApp', () => {
	it('rewrites the sentinel to empty when unset (root)', async () => {
		const { base } = await prepareApp({ src, dest, value: undefined });
		expect(base).toBe('');
		expect(await read('index.js')).toBe('const base = ""; fetch("/api/query");');
		expect(await read('nested', 'app.css')).toBe('url(/fonts/a.woff2)');
	});

	it('rewrites the sentinel to /reports', async () => {
		await prepareApp({ src, dest, value: '/reports' });
		expect(await read('index.js')).toBe('const base = "/reports"; fetch("/reports/api/query");');
	});

	it('normalises /apps/bi/', async () => {
		const { base } = await prepareApp({ src, dest, value: '/apps/bi/' });
		expect(base).toBe('/apps/bi');
		expect(await read('nested', 'app.css')).toBe('url(/apps/bi/fonts/a.woff2)');
	});

	it('leaves non-text files alone', async () => {
		await prepareApp({ src, dest, value: '/reports' });
		expect(await read('font.woff2')).toBe(`binary ${SENTINEL}`);
	});

	it('rejects an invalid value before writing anything', async () => {
		await expect(prepareApp({ src, dest, value: 'reports' })).rejects.toThrow(
			/EVIDENCE_BASE_PATH.*"reports"/
		);
		await expect(readFile(path.join(dest, 'index.js'))).rejects.toThrow();
	});

	it('starts from the pristine copy on a second run with a different value', async () => {
		await prepareApp({ src, dest, value: '/reports' });
		await prepareApp({ src, dest, value: '/apps/bi' });
		expect(await read('index.js')).toBe('const base = "/apps/bi"; fetch("/apps/bi/api/query");');
		expect(await readFile(path.join(src, 'index.js'), 'utf8')).toContain(SENTINEL);
	});
});

// The image runs this script with Bun; skip where Bun isn't installed (CI's
// unit-test job sets up Node only).
const hasBun = spawnSync('bun', ['--version']).status === 0;

describe.skipIf(!hasBun)('prepare-app.js as a script (bun)', () => {
	const script = path.join(import.meta.dirname, 'prepare-app.js');
	const run = (value: string | undefined) =>
		spawnSync('bun', [script, src, dest], {
			encoding: 'utf8',
			env: { ...process.env, EVIDENCE_BASE_PATH: value ?? '' }
		});

	it('exits non-zero with a message naming the variable on an invalid value', () => {
		const result = run('reports');
		expect(result.status).not.toBe(0);
		expect(result.stderr).toContain('EVIDENCE_BASE_PATH');
	});

	it('exits zero and reports the base on a valid value', () => {
		const result = run('/apps/bi/');
		expect(result.status).toBe(0);
		expect(result.stdout).toContain('/apps/bi');
	});
});
