import { stripBase } from '$cli/base-path-url';

/**
 * Download filename for the report at `pathname`: the path below the base,
 * slashes turned into dashes, `home` for the home page.
 */
export function reportFilename(pathname: string, base: string): string {
	const inside = stripBase(pathname, base) ?? pathname;
	const slug = inside === '/' ? 'home' : inside.replace(/^\//, '');
	return slug.replace(/\//g, '-') || 'report';
}
