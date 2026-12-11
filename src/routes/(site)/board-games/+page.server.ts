import { PUBLIC_PAYLOAD_URL } from '$app/env/public';
import { getParentSession } from '#lib/auth/parentSession.ts';
import type { PageServerLoad } from './$types';

async function fetchBGGCollection(
	username: string,
	retryCount = 0
): Promise<{ games: unknown[]; total: number; error?: string }> {
	const maxRetries = 5;
	const retryDelay = 3000;

	try {
		const url = `${PUBLIC_PAYLOAD_URL.replace(/\/$/, '')}/api/bgg/collection?username=${encodeURIComponent(username)}&stats=1`;
		const response = await fetch(url);

		// Handle 202 - BGG is queuing the request
		if (response.status === 202) {
			if (retryCount < maxRetries) {
				await new Promise((resolve) => setTimeout(resolve, retryDelay));
				return fetchBGGCollection(username, retryCount + 1);
			} else {
				return {
					games: [],
					total: 0,
					error: 'BGG took too long to prepare your collection. Please try again later.'
				};
			}
		}

		if (!response.ok) {
			const errorText = await response.text();
			console.error('BGG API Error:', response.status, errorText);
			return {
				games: [],
				total: 0,
				error: `BGG API returned ${response.status}.`
			};
		}

		const data = await response.json();

		if (data.error) {
			return { games: [], total: 0, error: data.error };
		}

		const games = data.docs ?? [];
		return {
			games,
			total: data.totalDocs ?? games.length
		};
	} catch (error) {
		console.error('Error fetching BGG collection:', error);
		return {
			games: [],
			total: 0,
			error: error instanceof Error ? error.message : 'Failed to load collection'
		};
	}
}

export const load: PageServerLoad = async ({ url, parent }) => {
	const session = await getParentSession(parent);
	const defaultUsername =
		typeof session?.user?.bggUsername === 'string' ? session.user.bggUsername : 'moose517';
	const username = url.searchParams.get('username') || defaultUsername;
	const result = await fetchBGGCollection(username);

	return {
		username,
		games: result.games,
		total: result.total,
		error: result.error
	};
};
