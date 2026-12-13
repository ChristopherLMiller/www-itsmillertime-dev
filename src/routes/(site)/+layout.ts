import { browser } from '$app/env';
import { loadSession } from '#lib/auth/loadSession.ts';
import { stabilizeSession } from '#lib/auth/stabilizeSession.ts';
import type { SessionShape } from '#lib/auth/sessionShape.ts';
import type { LayoutCacheData } from '#lib/cache/layoutCache.ts';
import type { LayoutLoad } from './$types';

export type { LayoutCacheData };

/** Last good client session — survives transient get-session /users/me failures. */
let clientSessionCache: SessionShape | undefined;

export const load: LayoutLoad = async (event) => {
	event.depends('app:layout');

	// This layout's own +layout.server.ts result arrives on `event.data`; `event.parent()`
	// only holds layouts above it, so reading it there left initialLayout null: the nav
	// rendered empty on the server and the browser fell back to a stale IndexedDB copy.
	const serverData = event.data as {
		session?: Awaited<ReturnType<typeof loadSession>>;
		initialLayout?: LayoutCacheData | null;
	} | null;
	const request = 'request' in event ? (event.request as Request) : undefined;

	// Prefer SSR-serialized values so the client universal load matches server HTML during hydration.
	// (Re-fetching session / nulling layout on browser caused root hydration_mismatch in SiteChrome.)
	let session = serverData?.session ?? (await loadSession(event.fetch, request));

	if (browser) {
		session = stabilizeSession(clientSessionCache ?? null, session);
		clientSessionCache = session;
	}

	const initialLayout = serverData?.initialLayout ?? null;

	return { session, initialLayout };
};
