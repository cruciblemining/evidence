// The Bun server's request pipeline, minus Bun and SvelteKit, so the order of
// checks (auth, outside-base, static, SSR) can be unit tested.

import { checkBasicAuth, SERVE_HARDENED_HEADERS } from './basic-auth.ts';
import { stripBase } from './base-path-url.ts';

export interface RequestHandlerOptions<S> {
	isServe: boolean;
	/** `kit.paths.base` of this build: `''` or e.g. `/reports`. */
	base: string;
	serveStatic: (req: Request) => Promise<Response | null>;
	/** SvelteKit SSR; gets the Bun server for the client address. */
	respond: (req: Request, server: S) => Promise<Response>;
}

export function createRequestHandler<S>(opts: RequestHandlerOptions<S>) {
	const { isServe, base, serveStatic, respond } = opts;
	return async (req: Request, server: S): Promise<Response> => {
		// Serve mode: basic auth must cover static responses too — Bun's
		// static branch returns before SvelteKit hooks run.
		if (isServe && !checkBasicAuth(req.headers.get('authorization'))) {
			return new Response('Unauthorized', {
				status: 401,
				headers: { 'WWW-Authenticate': 'Basic realm="evidence"' }
			});
		}

		// Requests outside the base never reach SvelteKit's hooks, so answer
		// them here (redirect `/`, 404 the rest with hardened headers).
		const outside = outsideBaseResponse(req, base);
		if (outside) return outside;

		// Try static assets first
		const staticResponse = await serveStatic(req);
		if (staticResponse) {
			if (isServe) {
				for (const [k, v] of Object.entries(SERVE_HARDENED_HEADERS)) {
					staticResponse.headers.set(k, v);
				}
			}
			return staticResponse;
		}

		// Fall through to SvelteKit SSR
		return respond(req, server);
	};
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
