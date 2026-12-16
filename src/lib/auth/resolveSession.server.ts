import { hasBetterAuthCookie } from '#lib/auth/hasBetterAuthCookie.ts';
import { mergeAuthResponses } from '#lib/auth/mergePayloadUser.ts';
import type { SessionShape } from '#lib/auth/sessionShape.ts';
import { getPayloadApiBaseUrl } from '#lib/payload/api-base-url.server.ts';
import { createPayloadFetch } from '#lib/payload.ts';
import type { RequestEvent } from '@sveltejs/kit';

export type { SessionShape };

/**
 * `partial`: signed in, but the Payload user (roles, NSFW preference) could not be read.
 * `unavailable`: the CMS could not say whether the visitor is signed in.
 */
export type SessionResolveStatus = 'authenticated' | 'unauthenticated' | 'partial' | 'unavailable';

export type SessionResolveResult = {
	status: SessionResolveStatus;
	session: SessionShape;
};

/** Coalesce concurrent gallery/API session lookups for the same cookie. */
const sessionInflight = new Map<string, Promise<SessionResolveResult>>();
const sessionCache = new Map<string, { expires: number; session: SessionShape }>();
const SESSION_CACHE_TTL_MS = 4_000;

/** Entries are only read for a few seconds, so drop the expired ones instead of keeping every cookie. */
function rememberSession(cookie: string, session: SessionShape): void {
	const now = Date.now();
	for (const [key, entry] of sessionCache) {
		if (entry.expires <= now) sessionCache.delete(key);
	}
	sessionCache.set(cookie, { expires: now + SESSION_CACHE_TTL_MS, session });
}

async function fetchOnce(
	payloadFetch: typeof globalThis.fetch,
	url: string
): Promise<Response | null> {
	try {
		return await payloadFetch(url);
	} catch {
		return null;
	}
}

/**
 * Authentik → Better Auth cookie on www → Payload user.
 * Talks to CMS directly with forwarded browser host/proto so the session
 * cookie name (`__Secure-` vs plain) matches what Better Auth expects.
 */
export async function resolveSession(
	fetchFn: typeof globalThis.fetch,
	request: Request
): Promise<SessionResolveResult> {
	if (!hasBetterAuthCookie(request.headers.get('cookie'))) {
		return { status: 'unauthenticated', session: null };
	}

	const payloadFetch = createPayloadFetch(fetchFn, request);
	const apiBase = getPayloadApiBaseUrl();

	let [sessionRes, meRes] = await Promise.all([
		fetchOnce(payloadFetch, `${apiBase}/auth/get-session`),
		fetchOnce(payloadFetch, `${apiBase}/users/me`)
	]);

	if (!sessionRes || sessionRes.status >= 500) {
		sessionRes = await fetchOnce(payloadFetch, `${apiBase}/auth/get-session`);
	}
	if (!sessionRes) {
		return { status: 'unavailable', session: null };
	}
	if (sessionRes.status >= 500) {
		return { status: 'unavailable', session: null };
	}
	if (!sessionRes.ok) {
		if (sessionRes.status === 401 || sessionRes.status === 403) {
			return { status: 'unauthenticated', session: null };
		}
		return { status: 'unavailable', session: null };
	}

	const { session, complete } = await mergeAuthResponses(sessionRes, meRes, () =>
		fetchOnce(payloadFetch, `${apiBase}/users/me`)
	);
	if (!session?.user) {
		return { status: complete ? 'unauthenticated' : 'unavailable', session };
	}
	return { status: complete ? 'authenticated' : 'partial', session };
}

export function shouldCacheSessionResolve(status: SessionResolveStatus): boolean {
	return status === 'authenticated' || status === 'unauthenticated';
}

/** Server-only session load (direct CMS URL for get-session + /users/me merge). */
export async function loadSession(
	fetchFn: typeof globalThis.fetch,
	request: Request
): Promise<SessionShape> {
	const result = await resolveSession(fetchFn, request);
	return result.session;
}

/**
 * One session per request (`event.locals`) plus a short cross-request cache
 * so batched gallery image requests do not stampede Payload.
 */
export async function loadSessionFromEvent(event: RequestEvent): Promise<SessionShape> {
	if (event.locals.session !== undefined) return event.locals.session;

	const cookie = event.request.headers.get('cookie') ?? '';
	if (!hasBetterAuthCookie(cookie)) {
		event.locals.session = null;
		return null;
	}

	const cached = sessionCache.get(cookie);
	if (cached && cached.expires > Date.now()) {
		event.locals.session = cached.session;
		return cached.session;
	}

	let pending = sessionInflight.get(cookie);
	if (!pending) {
		pending = resolveSession(event.fetch, event.request)
			.then((result) => {
				if (shouldCacheSessionResolve(result.status)) {
					rememberSession(cookie, result.session);
				}
				return result;
			})
			.finally(() => {
				sessionInflight.delete(cookie);
			});
		sessionInflight.set(cookie, pending);
	}

	const { status, session } = await pending;
	event.locals.session = session;
	event.locals.sessionUncertain = !shouldCacheSessionResolve(status);
	return session;
}
