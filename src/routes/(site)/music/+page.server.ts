import { PUBLIC_PAYLOAD_URL } from '$app/env/public';
import {
	MA_NOW_PLAYING_PATH,
	fromMaSnapshot,
	isMaSnapshot
} from '#lib/listening/musicAssistant.ts';
import {
	LISTENING_DEPENDENCY,
	isStatsRange,
	type NowPlayingResponse,
	type RecentResponse,
	type StatsRange,
	type StatsResponse
} from '#lib/listening/types.ts';
import type { PageServerLoad } from './$types';

const RECENT_COUNT = 25;

/** Short, stable hash so the share-image URL changes with the track (social sites cache by URL). */
function shortHash(text: string): string {
	let hash = 5381;
	for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
	return (hash >>> 0).toString(36);
}

/** `site` is the origin the request came in on, as other pages use: PUBLIC_URL can name a host that does not serve the site. */
function shareMeta(
	site: string,
	nowPlaying: NowPlayingResponse | null,
	recent: RecentResponse | null
) {
	const isPlaying = Boolean(nowPlaying?.isPlaying && nowPlaying.track);
	const track =
		(isPlaying ? nowPlaying?.track : null) ?? recent?.listens[0] ?? nowPlaying?.track ?? null;
	const total =
		typeof recent?.totalListens === 'number'
			? `${new Intl.NumberFormat('en-US').format(recent.totalListens)} listens and counting.`
			: '';
	const current = track
		? `${isPlaying ? 'Now spinning' : 'Last spun'}: “${track.name}” by ${track.artist}.`
		: '';
	const version = shortHash(`${isPlaying}|${track?.artist ?? ''}|${track?.name ?? ''}`);

	return {
		title: 'My Music | ItsMillerTime',
		description: [
			current,
			'What I’m listening to, my recent plays, and my top artists, albums and tracks.',
			total
		]
			.filter(Boolean)
			.join(' '),
		ogURL: `${site}/music`,
		metaImage: {
			url: `${site}/og-image/music.jpg?v=${version}`,
			width: 1200,
			height: 630
		}
	};
}

async function getJson<T>(fetchFn: typeof fetch, path: string): Promise<T | null> {
	const url = `${PUBLIC_PAYLOAD_URL.replace(/\/$/, '')}/api/${path}`;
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

export const load: PageServerLoad = async ({ fetch, url, depends }) => {
	depends(LISTENING_DEPENDENCY);
	const param = url.searchParams.get('range');
	const range: StatsRange = isStatsRange(param) ? param : 'this_month';

	const [nowPlaying, recent, stats] = await Promise.all([
		// Live now playing comes from Music Assistant; history and stats from ListenBrainz.
		getJson<unknown>(fetch, MA_NOW_PLAYING_PATH.slice(1)),
		getJson<RecentResponse>(fetch, `listenbrainz/recent?count=${RECENT_COUNT}`),
		getJson<StatsResponse>(fetch, `listenbrainz/stats?range=${range}`)
	]).then(
		([np, rest, st]) =>
			[isMaSnapshot(np) ? fromMaSnapshot(np) : null, rest, st] as [
				NowPlayingResponse | null,
				RecentResponse | null,
				StatsResponse | null
			]
	);

	return {
		range,
		nowPlaying,
		recent,
		stats,
		meta: shareMeta(url.origin, nowPlaying, recent)
	};
};
