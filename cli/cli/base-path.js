// Validation for EVIDENCE_BASE_PATH, shared by the build (svelte.config.js),
// the container entrypoint and tests. Plain JS so Node can import it from
// svelte.config.js and Bun can import it from the entrypoint without a build.

const SEGMENT = /^[A-Za-z0-9._~-]+$/;

/**
 * Validate and normalise a base path value.
 *
 * Unset or empty means root (`''`). Otherwise one trailing `/` is removed and
 * the result must be an absolute path of one or more plain segments
 * (`/reports`, `/apps/bi`). Throws on anything else.
 *
 * @param {string | undefined | null} value
 * @param {string} [name] variable name used in the error message
 * @returns {string} `''` for root, otherwise `/seg(/seg)*` with no trailing slash
 */
export function normaliseBasePath(value, name = 'EVIDENCE_BASE_PATH') {
	if (value === undefined || value === null || value === '') return '';

	const fail = () =>
		new Error(
			`Invalid ${name}: ${JSON.stringify(value)}. ` +
				'Expected an absolute path of plain segments, e.g. /reports or /apps/bi.'
		);

	const trimmed = value.endsWith('/') ? value.slice(0, -1) : value;
	if (!trimmed.startsWith('/')) throw fail();

	const segments = trimmed.slice(1).split('/');
	for (const segment of segments) {
		if (!SEGMENT.test(segment) || segment === '.' || segment === '..') throw fail();
	}
	return trimmed;
}
