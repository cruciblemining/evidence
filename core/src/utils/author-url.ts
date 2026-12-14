/**
 * Author-supplied link and asset URLs under a base path.
 *
 * Authors write URLs relative to the project root (`/detail`, `/logo.png`).
 * When the app is built with a base path (e.g. `/reports`), those need the
 * base in front. This module is the one owner of that rule:
 *
 * - a URL that starts with exactly one `/` gets the base prepended, even if it
 *   already starts with the base (no prefix detection);
 * - everything else (`detail`, `#x`, `?q`, `//host/x`, `https://...`) is
 *   returned unchanged.
 *
 * With no base configured every URL is returned unchanged.
 *
 * It prepends `base` rather than calling `resolve()`/`asset()` from
 * `$app/paths`: those parse the input as a route ID, so they drop empty and
 * `(group)` segments and throw on `[param]` segments, which would rewrite or
 * break author URLs that are only meant to gain a prefix.
 */
import { base } from '$app/paths';

export function isRootRelativeUrl(url: string): boolean {
	return url.startsWith('/') && !url.startsWith('//');
}

export function resolveAuthorUrl(url: string): string;
export function resolveAuthorUrl(url: string | undefined): string | undefined;
export function resolveAuthorUrl(url: string | undefined): string | undefined {
	if (!url || !base || !isRootRelativeUrl(url)) return url;
	return base + url;
}
