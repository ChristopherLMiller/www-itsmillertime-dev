/** Shapes of the CMS's /api/listenbrainz/* endpoints (cms-itsmillertime-dev). */

export const STATS_RANGES = [
	{ value: 'this_week', label: 'This week', previous: 'last week' },
	{ value: 'this_month', label: 'This month', previous: 'last month' },
	{ value: 'this_year', label: 'This year', previous: 'last year' },
	{ value: 'all_time', label: 'All time', previous: null }
] as const;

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

export type NowPlayingResponse = {
	isPlaying: boolean;
	track: ListeningTrack | null;
};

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
