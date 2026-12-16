import Markdoc, { type Schema } from '@markdoc/markdoc';
import { resolveAuthorUrl } from '../utils/author-url';

/**
 * Markdown image (`![alt](/logo.png)`). Same as Markdoc's default node, except
 * a project-root `src` gains the app's base path, matching the `image` tag.
 */
export const imageSchema: Schema = {
	...Markdoc.nodes.image,
	transform(node, config) {
		const attributes = node.transformAttributes(config);
		if (typeof attributes.src === 'string') attributes.src = resolveAuthorUrl(attributes.src);
		return new Markdoc.Tag('img', attributes, node.transformChildren(config));
	}
};
