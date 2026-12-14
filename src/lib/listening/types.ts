/**
 * Shapes of the CMS's /api/listenbrainz/* endpoints (cms-itsmillertime-dev). Now playing comes
 * from /api/music-assistant/* instead, mapped to `NowPlayingResponse` in musicAssistant.ts.
 */

export const STATS_RANGES = [
	{ value: 'this_week', label: 'This week', previous: 'last week' },
	{ value: 'this_month', label: 'This month', previous: 'last month' },
	{ value: 'this_year', label: 'This year', previous: 'last year' },
	{ value: 'all_time', label: 'All time', previous: null }
] as const;

/** `depends` key of the listening page's load; invalidated when a new track starts. */
export const LISTENING_DEPENDENCY = 'listening:data';

export type StatsRange = (typeof STATS_RANGES)[number]['value'];

export function isStatsRange(value: unknown): value is StatsRange {
	return STATS_RANGES.some((r) => r.value === value);
}

export type ListeningTrack = {
	name: string;
	artist: string;
	album: string | null;
	url: string;
	image: string | null;
};

export type PlaybackState = 'playing' | 'paused' | 'idle' | 'unknown';

/** Live track from Music Assistant (see musicAssistant.ts); the extra fields are optional for older payloads. */
export type NowPlayingTrack = ListeningTrack & {
	version?: string | null;
	artists?: string[];
	/** `track`, `radio`, `podcast_episode`, `audiobook`, … */
	mediaType?: string;
	/** Station name for radio. */
	station?: string | null;
	/** Seconds; null for live streams. */
	duration?: number | null;
	/** Seconds, as of `positionAt` (unix seconds). */
	position?: number;
	positionAt?: number;
	/** Unix seconds when position 0 was reached; elapsed is `now - startedAt` while playing. */
	startedAt?: number;
	endsAt?: number | null;
};

export type NowPlayingResponse = {
	isPlaying: boolean;
	/** Music Assistant's playback state; `paused` keeps the track but `isPlaying` is false. */
	state?: PlaybackState;
	/** Name of the Music Assistant player. */
	player?: string | null;
	track: NowPlayingTrack | null;
};

function isTrack(value: unknown): value is ListeningTrack {
	if (!value || typeof value !== 'object') return false;
	const t = value as Record<string, unknown>;
	return typeof t.name === 'string' && typeof t.artist === 'string' && typeof t.url === 'string';
}

export function isNowPlayingResponse(value: unknown): value is NowPlayingResponse {
	if (!value || typeof value !== 'object') return false;
	const v = value as Record<string, unknown>;
	return typeof v.isPlaying === 'boolean' && (v.track === null || isTrack(v.track));
}

export type RecentListen = ListeningTrack & {
	/** Unix seconds. */
	listenedAt: number | null;
};

export type RecentResponse = {
	totalListens: number | null;
	/** Unix seconds of the oldest listen on record. */
	firstListenAt: number | null;
	listens: RecentListen[];
};

export type StatsEntry = ListeningTrack & { count: number };

export type ActivityBucket = { label: string; fromTs: number; toTs: number; count: number };

export type StatsResponse = {
	range: StatsRange;
	fromTs: number | null;
	toTs: number | null;
	lastUpdated: number | null;
	totalListens: number | null;
	listenCount: number | null;
	previousListenCount: number | null;
	artistCount: number | null;
	albumCount: number | null;
	trackCount: number | null;
	/** Null while ListenBrainz has not calculated the range yet. */
	artists: StatsEntry[] | null;
	albums: StatsEntry[] | null;
	tracks: StatsEntry[] | null;
	activity: ActivityBucket[] | null;
	/** Listens by [weekday Mon=0…Sun=6][hour 0–23], in `timeZone`. */
	hourly: number[][] | null;
	timeZone: string;
};
