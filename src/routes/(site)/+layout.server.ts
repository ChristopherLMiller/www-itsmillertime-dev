import { loadSessionFromEvent } from '#lib/auth/loadSession.server.ts';
import { loadLayoutData } from '#lib/cache/layoutCache.server.ts';
import type { LayoutServerLoad } from './$types';

/** Server-side session + layout seed for every (site) document load. */
export const load: LayoutServerLoad = async (event) => {
	const [session, initialLayout] = await Promise.all([
		loadSessionFromEvent(event),
		loadLayoutData().catch(() => null)
	]);

	return { session, sessionUncertain: event.locals.sessionUncertain ?? false, initialLayout };
};
