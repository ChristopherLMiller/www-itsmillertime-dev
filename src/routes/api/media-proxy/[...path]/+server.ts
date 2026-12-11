import { applyCmsAuthHeaders } from '#lib/auth/sessionCookie.ts';
import { PUBLIC_PAYLOAD_URL } from '$app/env/public';
import type { RequestHandler } from './$types';

/** Only Payload upload file routes (`api/<collection>/file/<name>`) may be proxied. */
const PAYLOAD_FILE_PATH = /^api\/[^/]+\/file\/.+$/;

/**
 * Proxies media requests to Payload CMS with the user's auth cookies forwarded.
 * Used for restricted/NSFW images that require authentication to access.
 * Public images should be loaded directly from the CMS to avoid unnecessary latency.
 */
const proxy: RequestHandler = async ({ request, params, url }) => {
	if (!PAYLOAD_FILE_PATH.test(params.path)) {
		return new Response(null, { status: 404 });
	}

	// Keep the query string: Payload storage adapters need `?prefix=` to locate the file.
	const targetUrl = `${PUBLIC_PAYLOAD_URL.replace(/\/$/, '')}/${params.path}${url.search}`;

	const headers = new Headers();
	headers.set('accept', request.headers.get('accept') ?? '*/*');
	applyCmsAuthHeaders(headers, request);

	const response = await fetch(targetUrl, {
		method: 'GET',
		headers,
		redirect: 'follow'
	});

	if (!response.ok) {
		return new Response(null, { status: response.status, statusText: response.statusText });
	}

	const responseHeaders = new Headers();
	const contentType = response.headers.get('content-type');
	if (contentType) responseHeaders.set('content-type', contentType);

	const contentLength = response.headers.get('content-length');
	if (contentLength) responseHeaders.set('content-length', contentLength);

	// These bytes were fetched with the viewer's credentials: never let a shared cache (CDN,
	// reverse proxy) store them, or restricted images would be served to anonymous visitors.
	responseHeaders.set('cache-control', 'private, max-age=86400');
	responseHeaders.set('vary', 'cookie');

	return new Response(response.body, { status: 200, headers: responseHeaders });
};

export const GET = proxy;
