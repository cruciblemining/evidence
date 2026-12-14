// HTTP behaviour through nginx: outside-base handling, the serve-mode
// perimeter and basic auth.
import { expect, test } from '../fixtures.ts';

const HARDENED = ['x-content-type-options', 'referrer-policy', 'x-frame-options'];

test.describe('outside the base', () => {
	test('GET / redirects to the base @ci', async ({ request, target }) => {
		test.skip(!target.base, 'root build serves / itself');
		const res = await request.get('/', { maxRedirects: 0 });
		expect(res.status()).toBe(302);
		expect(res.headers()['location']).toBe(`${target.base}/`);
	});

	test('/<base> without a trailing slash answers 308', async ({ request, target }) => {
		test.skip(!target.base, 'root build has no base');
		const res = await request.get(target.base, { maxRedirects: 0 });
		expect(res.status()).toBe(308);
		expect(res.headers()['location']).toBe(`${target.base}/`);
	});

	test('other paths 404 with hardened headers @ci', async ({ request, target }) => {
		test.skip(!target.base, 'root build has no outside');
		for (const p of [
			'/other',
			`${target.base}x/api/switch-org`,
			'/logo.png',
			'/_app/version.json'
		]) {
			const res = await request.get(p, { maxRedirects: 0 });
			expect(res.status(), p).toBe(404);
			for (const h of HARDENED) expect(res.headers()[h], `${p} ${h}`).toBeTruthy();
		}
	});
});

test.describe('serve-mode perimeter', () => {
	for (const p of [
		'/api/switch-org',
		'/api/switch%2Dorg',
		'/api/switch%2dorg',
		'/login',
		'/api/auth/status',
		'/api/logout',
		'/api/project-changed'
	]) {
		test(`${p} is blocked`, async ({ request, under }) => {
			const res = await request.post(under(p), { data: {}, maxRedirects: 0 });
			expect(res.status()).toBe(404);
		});
	}

	test('the query API stays open to authenticated clients', async ({ request, under }) => {
		const res = await request.post(under('/api/query'), {
			data: { sql: 'select 1 as one' }
		});
		expect(res.status()).toBe(200);
	});
});

test.describe('basic auth through nginx', () => {
	test('pages, static files and / need credentials', async ({ baseURL, under }) => {
		// Plain fetch: Playwright request contexts inherit the configured credentials.
		for (const p of [under('/'), under('/logo.png'), under('/detail'), '/']) {
			const res = await fetch(new URL(p, baseURL), { redirect: 'manual' });
			expect(res.status, p).toBe(401);
			expect(res.headers.get('location'), p).toBeNull();
		}
	});

	test('static files carry the hardened headers', async ({ request, under }) => {
		const res = await request.get(under('/logo.png'));
		expect(res.status()).toBe(200);
		for (const h of HARDENED) expect(res.headers()[h], h).toBeTruthy();
	});
});
