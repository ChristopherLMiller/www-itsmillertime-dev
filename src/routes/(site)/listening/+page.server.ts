import { PUBLIC_PAYLOAD_URL } from '$app/env/public';
import {
	isStatsRange,
	type NowPlayingResponse,
	type RecentResponse,
	type StatsRange,
	type StatsResponse
} from '#lib/listening/types.ts';
import type { PageServerLoad } from './$types';

const RECENT_COUNT = 25;

async function getJson<T>(fetchFn: typeof fetch, path: string): Promise<T | null> {
	const url = `${PUBLIC_PAYLOAD_URL.replace(/\/$/, '')}/api/listenbrainz/${path}`;
	try {
		const res = await fetchFn(url, { headers: { Accept: 'application/json' } });
		if (!res.ok) {
			console.error(`Listening page: ${path} responded ${res.status}`);
			return null;
		}
		return (await res.json()) as T;
	} catch (error) {
		console.error(`Listening page: ${path} failed:`, error);
		return null;
	}
}

export const load: PageServerLoad = async ({ fetch, url }) => {
	const param = url.searchParams.get('range');
	const range: StatsRange = isStatsRange(param) ? param : 'this_month';

	const [nowPlaying, recent, stats] = await Promise.all([
		getJson<NowPlayingResponse>(fetch, 'now-playing'),
		getJson<RecentResponse>(fetch, `recent?count=${RECENT_COUNT}`),
		getJson<StatsResponse>(fetch, `stats?range=${range}`)
	]);

	return {
		range,
		nowPlaying,
		recent,
		stats,
		meta: {
			title: 'Listening | ItsMillerTime',
			description:
				'What I’m listening to right now, my recent plays, and my top artists, albums and tracks, from ListenBrainz.'
		}
	};
};
