// The Bun server's request pipeline, minus Bun and SvelteKit, so the order of
// checks (auth, outside-base, static, SSR) can be unit tested.

import { checkBasicAuth, SERVE_HARDENED_HEADERS } from './basic-auth.ts';
import { outsideBaseResponse } from './base-path-url.ts';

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
