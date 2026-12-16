import { json, type RequestEvent } from '@sveltejs/kit';
import { clientKey, createRateLimiter } from './rateLimit.server.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Web Share Target posts come from the operating system and look cross-site. The route requires
 * an admin session, and the session cookie is SameSite=Lax, so other sites cannot use it.
 */
const CROSS_SITE_ALLOWED = new Set(['/api/share-target']);

/** Public forms that send email, with the catch-all proxy's paths to the same CMS endpoints. */
const FORM_PATHS = new Set([
	'/api/contact',
	'/api/contact-form',
	'/api/gallery/product-request',
	'/api/gallery-product-request'
]);
const formLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 });

const normalizePath = (path: string) => path.replace(/\/+$/, '').toLowerCase() || '/';

/**
 * True when another website's page is making a request that changes something. Replaces
 * SvelteKit's own check, which cannot exempt a single route. Non-browser clients send none of
 * these headers; they carry no visitor's cookies, so they are no CSRF risk.
 */
export function isCrossSiteWrite(request: Request, url: URL): boolean {
	if (SAFE_METHODS.has(request.method)) return false;
	if (CROSS_SITE_ALLOWED.has(normalizePath(url.pathname))) return false;

	const site = request.headers.get('sec-fetch-site');
	if (site) return site === 'cross-site';

	const origin = request.headers.get('origin');
	if (!origin) return false;
	try {
		return new URL(origin).host !== (request.headers.get('host') ?? url.host);
	} catch {
		return true; // "null": sandboxed frames and the like
	}
}

/** A response when the request must not go any further. */
export function guardRequest(event: RequestEvent): Response | null {
	const { request, url } = event;
	if (isCrossSiteWrite(request, url)) {
		return json({ error: 'Cross-site requests are not allowed' }, { status: 403 });
	}
	if (request.method === 'POST' && FORM_PATHS.has(normalizePath(url.pathname))) {
		const retryAfter = formLimiter(clientKey(event));
		if (retryAfter > 0) {
			return json(
				{ error: 'Too many messages in a short time. Please try again in a few minutes.' },
				{ status: 429, headers: { 'retry-after': String(retryAfter) } }
			);
		}
	}
	return null;
}
