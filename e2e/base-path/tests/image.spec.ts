// Container image only: base path at start-up, restarts, bad values and a
// read-only root filesystem.
import { spawnSync } from 'node:child_process';
import { expect, SENTINEL, test } from '../fixtures.ts';
import { composeOrThrow, waitForHttp } from '../stack.ts';
import type { Target } from '../targets.ts';
import { CREDENTIALS, IMAGE } from '../targets.ts';

const auth = `Basic ${Buffer.from(`${CREDENTIALS.username}:${CREDENTIALS.password}`).toString('base64')}`;

test.describe('container image @image', () => {
	test('no response leaks the build sentinel @ci', async ({ page, request, under, sameOrigin }) => {
		// The page load runs through the catch-all, which checks every header
		// and text body on image targets; this adds files the page may not fetch.
		await page.goto(under('/charts'), { waitUntil: 'networkidle' });
		expect(sameOrigin.length).toBeGreaterThan(5);
		for (const p of ['/_app/version.json', '/_app/env.js', '/sandbox/html-runtime.js']) {
			const res = await request.get(under(p));
			const text = `${JSON.stringify(res.headers())}\n${await res.text()}`;
			expect(text, p).not.toContain(SENTINEL);
		}
	});

	test('runs with a read-only root filesystem', async ({ target }) => {
		const id = composeOrThrow(target, ['ps', '--quiet', 'app']).trim();
		const inspect = spawnSync(
			'docker',
			['inspect', '--format', '{{.HostConfig.ReadonlyRootfs}}', id],
			{
				encoding: 'utf8'
			}
		);
		expect(inspect.stdout.trim()).toBe('true');
	});

	test('an invalid EVIDENCE_BASE_PATH stops the container before serving', async () => {
		const result = spawnSync(
			'docker',
			['run', '--rm', '--read-only', '--tmpfs', '/tmp', '-e', 'EVIDENCE_BASE_PATH=reports', IMAGE],
			{ encoding: 'utf8', timeout: 60_000 }
		);
		expect(result.status).not.toBe(0);
		expect(`${result.stdout}${result.stderr}`).toContain('EVIDENCE_BASE_PATH');
		expect(`${result.stdout}${result.stderr}`).not.toContain('Ready at');
	});

	test('a restart applies a changed base path', async ({ target }) => {
		const url = (p: string) => `http://localhost:${target.port}${p}`;
		const get = (p: string) =>
			fetch(url(p), { headers: { authorization: auth }, redirect: 'manual' });
		const other = target.base === '/apps/bi' ? '/reports' : '/apps/bi';
		try {
			recreateApp(target, { E2E_BASE_PATH: other });
			await waitForHttp(url(`${other}/`));
			expect((await get(`${other}/`)).status).toBe(200);
			if (target.base) expect((await get(`${target.base}/`)).status).toBe(404);
		} finally {
			recreateApp(target);
			await waitForHttp(url(`${target.base}/`));
		}
	});
});

/** Recreate the app container, then restart nginx so it resolves the new container. */
function recreateApp(target: Target, env: Record<string, string> = {}) {
	composeOrThrow(target, ['up', '--detach', '--force-recreate', '--no-deps', 'app'], env);
	composeOrThrow(target, ['restart', 'nginx'], env);
}
