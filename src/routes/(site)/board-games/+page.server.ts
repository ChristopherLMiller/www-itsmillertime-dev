import { loadSessionFromEvent } from '#lib/auth/loadSession.server.ts';
import { loadBggCollection } from '#lib/cache/bggCache.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	event.depends('app:board-games');
	const session = await loadSessionFromEvent(event);
	const defaultUsername =
		typeof session?.user?.bggUsername === 'string' ? session.user.bggUsername : 'moose517';
	const username = event.url.searchParams.get('username') || defaultUsername;
	const { games, total, error, pending = false } = await loadBggCollection(username);

	return { username, games, total, error, pending };
};
