import type { AssetDeliveryContext } from '../../common/asset-delivery-context';
import { resolveAuthorUrl } from '../../../utils/author-url';

/**
 * Expands short evd_ aliases to the authenticated image proxy path.
 * Uploaded images are private blobs, only readable via Studio's proxy —
 * e.g. evd_<orgId>/abc.png -> /upload-image/<orgId>/abc.png
 * A project-root path (/logo.png) gains the app's base path, if any.
 */
export function expandImageUrl(
	url: string | undefined,
	assetDelivery: AssetDeliveryContext | undefined
): string | undefined {
	if (!url) return url;
	if (url.startsWith('evd_')) {
		const proxied = `/upload-image/${url.substring(4)}`;
		return assetDelivery ? assetDelivery.authorize(proxied) : proxied;
	}
	return resolveAuthorUrl(url);
}
