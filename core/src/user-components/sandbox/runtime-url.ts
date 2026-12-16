import { asset } from '$app/paths';

/**
 * Absolute URL of a sandbox runtime bundle (served from the app's static
 * `sandbox/` dir), versioned for cache busting. Absolute because the iframe's
 * srcdoc has no base URL of its own; `asset()` adds the app's base path.
 * Empty during SSR, where there is no origin.
 */
export function sandboxRuntimeUrl(runtimePath: string, version: string | number): string {
	if (typeof window === 'undefined') return '';
	return `${window.location.origin}${asset(runtimePath)}?v=${version}`;
}
