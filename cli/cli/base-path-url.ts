// Request-path handling for builds served under a base path (EVIDENCE_BASE_PATH).
// Shared by the SvelteKit app (via $cli, client and server) and the Bun server
// in server.ts. No imports: the client bundle pulls this in.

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
