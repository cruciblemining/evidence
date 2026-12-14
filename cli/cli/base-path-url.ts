// Request-path handling for builds served under a base path (EVIDENCE_BASE_PATH).
// Shared by the SvelteKit hooks (via $cli) and the Bun server in server.ts,
// which runs before SvelteKit and owns requests outside the base.

import { SERVE_HARDENED_HEADERS } from './basic-auth.ts';

/**
 * The path below `base`, or null when `pathname` is outside it. Matches on a
 * segment boundary only: base `/reports` owns `/reports` and `/reports/...`,
 * not `/reportsx`. `/reports` itself maps to `/`. With base `''` every path is
 * inside and returned unchanged.
 */
export function stripBase(pathname: string, base: string): string | null {
	if (!base) return pathname;
	if (pathname === base) return '/';
	if (pathname.startsWith(`${base}/`)) return pathname.slice(base.length);
	return null;
}

// Routes that only exist for Studio auth or dev reload — neither can occur in
// serve mode (serve requires connection.yaml and ships immutable content).
export const SERVE_DISABLED_PATHS = [
	'/login',
	'/api/auth/status',
	'/api/logout',
	'/api/switch-org',
	'/api/project-changed'
];

/**
 * Whether a raw request pathname hits a serve-disabled route, however it is
 * written. The base is removed on a segment boundary, then the rest is
 * percent-decoded (SvelteKit routes on the decoded path, so `/api/switch%2Dorg`
 * reaches `/api/switch-org`). Fails closed: a path outside the base or one that
 * can't be decoded counts as blocked.
 */
export function isServeDisabledPath(pathname: string, base: string): boolean {
	const inside = stripBase(pathname, base);
	if (inside === null) return true;
	let decoded: string;
	try {
		decoded = decodeURIComponent(inside);
	} catch {
		return true;
	}
	return SERVE_DISABLED_PATHS.some((p) => decoded === p || decoded.startsWith(`${p}/`));
}

/**
 * Response for a request outside the base, or null when the request is inside
 * it (or the build has no base). SvelteKit 404s these itself, but before its
 * `handle` hook runs, so without this they'd miss the hardened headers.
 * `GET /` redirects to the app so a bare host still lands somewhere useful.
 */
export function outsideBaseResponse(req: Request, base: string): Response | null {
	if (!base) return null;
	const { pathname } = new URL(req.url);
	if (stripBase(pathname, base) !== null) return null;
	if (pathname === '/' && (req.method === 'GET' || req.method === 'HEAD')) {
		return new Response(null, { status: 302, headers: { Location: `${base}/` } });
	}
	return new Response('Not Found', { status: 404, headers: { ...SERVE_HARDENED_HEADERS } });
}
