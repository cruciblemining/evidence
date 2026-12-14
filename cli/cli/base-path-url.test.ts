import { describe, expect, it } from 'vitest';
import { isServeDisabledPath, outsideBaseResponse, stripBase } from './base-path-url.ts';

describe('stripBase', () => {
	it('returns the path unchanged with no base', () => {
		expect(stripBase('/detail', '')).toBe('/detail');
		expect(stripBase('/', '')).toBe('/');
	});

	it.each([
		['/reports', '/'],
		['/reports/', '/'],
		['/reports/detail', '/detail'],
		['/reports/reports/q3', '/reports/q3']
	])('strips /reports from %s', (input, expected) => {
		expect(stripBase(input, '/reports')).toBe(expected);
	});

	it.each(['/', '/other', '/reportsx', '/reportsx/api/switch-org', '/Reports/detail'])(
		'treats %s as outside /reports',
		(input) => {
			expect(stripBase(input, '/reports')).toBeNull();
		}
	);

	it('handles a multi-segment base', () => {
		expect(stripBase('/apps/bi/detail', '/apps/bi')).toBe('/detail');
		expect(stripBase('/apps/detail', '/apps/bi')).toBeNull();
	});
});

describe('isServeDisabledPath', () => {
	describe.each(['', '/reports'])('base %j', (base) => {
		it.each([
			'/login',
			'/login/callback',
			'/api/auth/status',
			'/api/logout',
			'/api/switch-org',
			'/api/switch%2Dorg',
			'/api/switch%2dorg',
			'/api%2Fswitch-org',
			'/api/project-changed',
			'/api/project-changed/x',
			'/%6Cogin'
		])('blocks %s', (path) => {
			expect(isServeDisabledPath(`${base}${path}`, base)).toBe(true);
		});

		it.each(['/', '/detail', '/api/query', '/loginx', '/api/switch-orgs'])('allows %s', (path) => {
			expect(isServeDisabledPath(`${base}${path}`, base)).toBe(false);
		});

		it('treats a malformed percent sequence as blocked', () => {
			expect(isServeDisabledPath(`${base}/api/%E0%A4%A`, base)).toBe(true);
		});
	});

	it('treats a path outside the base as blocked', () => {
		expect(isServeDisabledPath('/reportsx/api/switch-org', '/reports')).toBe(true);
		expect(isServeDisabledPath('/api/switch-org', '/reports')).toBe(true);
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
