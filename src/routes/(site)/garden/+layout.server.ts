import { loadSessionFromEvent } from '#lib/auth/loadSession.server.ts';
import { isAdminRole } from '#lib/auth/isAdminRole.ts';
import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async (event) => {
	const session = await loadSessionFromEvent(event);
	if (!session?.user) {
		error(403, 'Forbidden');
	}
	if (!isAdminRole(session.user)) {
		error(403, 'Forbidden');
	}
	return {};
};
