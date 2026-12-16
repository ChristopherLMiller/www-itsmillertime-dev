import { browser } from '$app/env';
import { loadSession } from '#lib/auth/loadSession.ts';
import { stabilizeSession } from '#lib/auth/stabilizeSession.ts';
import type { SessionShape } from '#lib/auth/sessionShape.ts';
import type { LayoutLoad } from './$types';

/** Last good client session — survives transient get-session /users/me failures. */
let clientSessionCache: SessionShape | undefined;

export const load: LayoutLoad = async (event) => {
	event.depends('app:layout');

	// This layout's own +layout.server.ts result arrives on `event.data`; `event.parent()`
	// only holds layouts above it, so reading it there left initialLayout null: the nav
	// rendered empty on the server and the browser fell back to a stale IndexedDB copy.
	const { sessionUncertain, initialLayout } = event.data;
	let session = event.data.session;

	if (browser) {
		// Only ask again when the server couldn't confirm the session. A confirmed "signed out"
		// is final, so anonymous visits make no session request at all.
		if (sessionUncertain) {
			session = stabilizeSession(
				clientSessionCache ?? null,
				(await loadSession(event.fetch)) ?? session
			);
		}
		clientSessionCache = session;
	}

	return { session, sessionUncertain, initialLayout };
};
