import { error, json, redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { canAccessAdmin, isProtectedAdminPath } from '#lib/auth/requireAdmin.server.ts';
import { hasBetterAuthCookie } from '#lib/auth/hasBetterAuthCookie.ts';
import { loadSessionFromEvent } from '#lib/auth/loadSession.server.ts';
import { ensureCmsWebhookHub } from '#lib/cms-events/hub.server.ts';
import { hrefWithCallback } from '#lib/auth/returnTo.ts';
import { withSecurityHeaders } from '#lib/security/headers.server.ts';
import { guardRequest } from '#lib/security/requestGuards.server.ts';

/** Listen for CMS changes from startup: they clear the cache for signed-out visitors. */
export const init: ServerInit = () => {
	ensureCmsWebhookHub();
};

const handleRequest: Handle = async ({ event, resolve }) => {
	const start = Date.now();
	const ip = event.getClientAddress();
	const method = event.request.method;
	const path = event.url.pathname;

	const refused = guardRequest(event);
	if (refused) {
		console.log(
			`[${new Date().toISOString()}] ${ip} ${method} ${path} ${refused.status} ${Date.now() - start}ms`
		);
		return refused;
	}

	if (hasBetterAuthCookie(event.request.headers.get('cookie')) && !path.startsWith('/api/auth/')) {
		await loadSessionFromEvent(event);
	}

	if (isProtectedAdminPath(path)) {
		const user = event.locals.session?.user ?? null;
		if (!canAccessAdmin(user)) {
			const response = path.startsWith('/api/')
				? json({ error: 'Forbidden' }, { status: 403 })
				: null;
			if (response) {
				console.log(
					`[${new Date().toISOString()}] ${ip} ${method} ${path} ${response.status} ${Date.now() - start}ms`
				);
				return response;
			}
			if (!user) {
				redirect(302, hrefWithCallback('/account/login', `${path}${event.url.search}`));
			}
			error(403, 'Forbidden');
		}
	}

	const response = await resolve(event);

	const duration = Date.now() - start;
	console.log(
		`[${new Date().toISOString()}] ${ip} ${method} ${path} ${response.status} ${duration}ms`
	);

	return response;
};

export const handle: Handle = async (input) => withSecurityHeaders(await handleRequest(input));
