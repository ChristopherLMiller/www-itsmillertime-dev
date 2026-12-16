const HEADERS: Record<string, string> = {
	'strict-transport-security': 'max-age=31536000',
	'x-content-type-options': 'nosniff',
	'x-frame-options': 'SAMEORIGIN',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'permissions-policy': 'camera=(), microphone=(), geolocation=(self), payment=()',
	// Pages rendered by SvelteKit bring the full policy from vite.config.ts.
	'content-security-policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'"
};

/** Add the security headers a response does not already set. */
export function withSecurityHeaders(response: Response): Response {
	const headers = new Headers(response.headers);
	for (const [name, value] of Object.entries(HEADERS)) {
		if (!headers.has(name)) headers.set(name, value);
	}
	// A copy, because responses passed straight through from fetch() have read-only headers.
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
}
