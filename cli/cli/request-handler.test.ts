import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequestHandler, outsideBaseResponse } from './request-handler.ts';

const AUTH = `Basic ${Buffer.from('u:p').toString('base64')}`;

function setup(base: string, isServe = true) {
	const serveStatic = vi.fn(async (req: Request) =>
		new URL(req.url).pathname === `${base}/logo.png` ? new Response('png') : null
	);
	const respond = vi.fn(async () => new Response('page'));
	const handler = createRequestHandler<null>({ isServe, base, serveStatic, respond });
	const get = (path: string, init: RequestInit = {}) =>
		handler(new Request(`http://localhost${path}`, init), null);
	return { get, serveStatic, respond };
}

beforeEach(() => {
	vi.stubEnv('EVIDENCE_AUTH_DISABLED', '');
	vi.stubEnv('EVIDENCE_BASIC_USER', '');
	vi.stubEnv('EVIDENCE_BASIC_PASSWORD', '');
});
afterEach(() => vi.unstubAllEnvs());

describe('requests outside the base (/reports)', () => {
	it('redirects GET / to /reports/ with no auth configured', async () => {
		const res = await setup('/reports').get('/');
		expect(res.status).toBe(302);
		expect(res.headers.get('Location')).toBe('/reports/');
	});

	it('redirects GET / with valid credentials', async () => {
		vi.stubEnv('EVIDENCE_BASIC_USER', 'u');
		vi.stubEnv('EVIDENCE_BASIC_PASSWORD', 'p');
		const res = await setup('/reports').get('/', { headers: { authorization: AUTH } });
		expect(res.status).toBe(302);
	});

	it('answers GET / without credentials with 401, not a redirect', async () => {
		vi.stubEnv('EVIDENCE_BASIC_USER', 'u');
		vi.stubEnv('EVIDENCE_BASIC_PASSWORD', 'p');
		const res = await setup('/reports').get('/');
		expect(res.status).toBe(401);
		expect(res.headers.get('Location')).toBeNull();
	});

	it.each(['/other', '/reportsx/api/switch-org', '/logo.png', '/_app/version.json'])(
		'404s %s with hardened headers and never reaches the app',
		async (path) => {
			const { get, serveStatic, respond } = setup('/reports');
			const res = await get(path);
			expect(res.status).toBe(404);
			expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
			expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
			expect(res.headers.get('X-Frame-Options')).toBe('DENY');
			expect(serveStatic).not.toHaveBeenCalled();
			expect(respond).not.toHaveBeenCalled();
		}
	);

	it('passes /reports (no slash) to SvelteKit, which answers 308', async () => {
		const { get, respond } = setup('/reports');
		await get('/reports');
		expect(respond).toHaveBeenCalledOnce();
	});
});

describe('requests under the base', () => {
	it('serves static files with hardened headers in serve mode', async () => {
		const res = await setup('/reports').get('/reports/logo.png');
		expect(await res.text()).toBe('png');
		expect(res.headers.get('X-Frame-Options')).toBe('DENY');
	});

	it('requires credentials for static files when auth is configured', async () => {
		vi.stubEnv('EVIDENCE_BASIC_USER', 'u');
		vi.stubEnv('EVIDENCE_BASIC_PASSWORD', 'p');
		const res = await setup('/reports').get('/reports/logo.png');
		expect(res.status).toBe(401);
	});

	it('falls through to SvelteKit for pages', async () => {
		const res = await setup('/reports').get('/reports/detail');
		expect(await res.text()).toBe('page');
	});
});

describe('root build', () => {
	it('passes / to SvelteKit', async () => {
		const res = await setup('').get('/');
		expect(await res.text()).toBe('page');
	});

	it('passes /other to SvelteKit', async () => {
		const { get, respond } = setup('');
		await get('/other');
		expect(respond).toHaveBeenCalledOnce();
	});
});

describe('outsideBaseResponse', () => {
	const req = (path: string, method = 'GET') => new Request(`http://localhost${path}`, { method });

	it('does nothing without a base', () => {
		expect(outsideBaseResponse(req('/'), '')).toBeNull();
		expect(outsideBaseResponse(req('/other'), '')).toBeNull();
	});

	it('redirects GET / to the base', () => {
		const res = outsideBaseResponse(req('/'), '/reports')!;
		expect(res.status).toBe(302);
		expect(res.headers.get('Location')).toBe('/reports/');
	});

	it.each(['/other', '/reportsx', '/reportsx/api/switch-org', '/_app/immutable/x.js'])(
		'404s %s with hardened headers',
		(path) => {
			const res = outsideBaseResponse(req(path), '/reports')!;
			expect(res.status).toBe(404);
			expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
			expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
			expect(res.headers.get('X-Frame-Options')).toBe('DENY');
		}
	);

	it('404s non-GET requests to /', () => {
		expect(outsideBaseResponse(req('/', 'POST'), '/reports')!.status).toBe(404);
	});

	it.each(['/reports', '/reports/', '/reports/detail', '/reports/_app/immutable/x.js'])(
		'leaves %s to the app',
		(path) => {
			expect(outsideBaseResponse(req(path), '/reports')).toBeNull();
		}
	);
});
