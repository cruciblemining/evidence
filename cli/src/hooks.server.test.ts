import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

type PathsShim = typeof import('../../core/src/shims/paths.ts');

async function loadHandle(base: '' | '/reports') {
	vi.resetModules();
	vi.doMock('$app/paths', async () =>
		(await vi.importActual<PathsShim>('$app/paths')).createPaths(base)
	);
	const { handle } = await import('./hooks.server');
	return handle;
}

function call(
	handle: Awaited<ReturnType<typeof loadHandle>>,
	pathname: string,
	init: { method?: string; authorization?: string } = {}
) {
	const headers = new Headers();
	if (init.authorization) headers.set('authorization', init.authorization);
	const event = {
		url: new URL(`http://localhost${pathname}`),
		request: new Request(`http://localhost${pathname}`, {
			method: init.method ?? 'POST',
			headers
		})
	} as unknown as RequestEvent;
	const resolve = vi.fn(async () => new Response('ok', { status: 200 }));
	return handle({ event, resolve });
}

let projectDir: string;

beforeAll(async () => {
	projectDir = await mkdtemp(path.join(tmpdir(), 'evd-hooks-'));
	await mkdir(path.join(projectDir, 'static'));
	await writeFile(path.join(projectDir, 'static', 'logo.png'), 'png');
});

afterAll(async () => {
	await rm(projectDir, { recursive: true, force: true });
});

beforeEach(() => {
	vi.stubEnv('EVIDENCE_PROJECT_CWD', projectDir);
	vi.stubEnv('EVIDENCE_SERVE', '1');
	vi.stubEnv('EVIDENCE_BASIC_USER', '');
	vi.stubEnv('EVIDENCE_BASIC_PASSWORD', '');
	vi.stubEnv('EVIDENCE_AUTH_DISABLED', '');
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.doUnmock('$app/paths');
});

describe.each(['', '/reports'] as const)('serve-mode block list, base %j', (base) => {
	it.each([
		'/api/switch-org',
		'/api/switch%2Dorg',
		'/api/switch-org/x',
		'/login',
		'/api/project-changed',
		'/api/auth/status',
		'/api/logout'
	])('404s %s', async (p) => {
		const res = await call(await loadHandle(base), `${base}${p}`);
		expect(res.status).toBe(404);
	});

	it('lets /api/query through', async () => {
		const res = await call(await loadHandle(base), `${base}/api/query`);
		expect(res.status).toBe(200);
	});
});

describe('serve-mode block list, base /reports', () => {
	it('treats /reportsx/api/switch-org as outside the base', async () => {
		const res = await call(await loadHandle('/reports'), '/reportsx/api/switch-org');
		expect(res.status).toBe(404);
	});
});

describe('project static files', () => {
	it('serves /logo.png on a root build', async () => {
		const res = await call(await loadHandle(''), '/logo.png', { method: 'GET' });
		expect(res.status).toBe(200);
		expect(await res.text()).toBe('png');
	});

	it('serves /reports/logo.png and not /logo.png on a /reports build', async () => {
		const handle = await loadHandle('/reports');
		const hit = await call(handle, '/reports/logo.png', { method: 'GET' });
		expect(hit.status).toBe(200);
		expect(hit.headers.get('Content-Type')).toBe('image/png');
		expect(hit.headers.get('X-Frame-Options')).toBe('DENY');

		const miss = await call(handle, '/logo.png', { method: 'GET' });
		expect(await miss.text()).not.toBe('png');
	});

	it('requires basic auth for a static file under the base', async () => {
		vi.stubEnv('EVIDENCE_BASIC_USER', 'u');
		vi.stubEnv('EVIDENCE_BASIC_PASSWORD', 'p');
		const handle = await loadHandle('/reports');
		const denied = await call(handle, '/reports/logo.png', { method: 'GET' });
		expect(denied.status).toBe(401);

		const ok = await call(handle, '/reports/logo.png', {
			method: 'GET',
			authorization: `Basic ${Buffer.from('u:p').toString('base64')}`
		});
		expect(ok.status).toBe(200);
	});
});
