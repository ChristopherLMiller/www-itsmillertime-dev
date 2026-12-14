import type { NowPlayingResponse, NowPlayingTrack, PlaybackState } from './types.ts';

/**
 * Live now-playing from Music Assistant, as the CMS serves it
 * (cms-itsmillertime-dev `src/lib/music-assistant/state.ts`):
 *
 *   GET /api/music-assistant/now-playing          JSON snapshot
 *   GET /api/music-assistant/now-playing/stream   SSE, `now-playing` events with the same snapshot
 *
 * Mapped here into the site's `NowPlayingResponse`, so the widget and /music keep one shape.
 */

export const MA_NOW_PLAYING_PATH = '/music-assistant/now-playing';
export const MA_NOW_PLAYING_STREAM_PATH = '/music-assistant/now-playing/stream';

/** A "playing" track this long past its end with no new event has stopped (same grace as the CMS). */
const ENDED_GRACE_SECONDS = 30;

type MaTrack = {
	title: string;
	version: string | null;
	artist: string | null;
	artists: string[];
	album: string | null;
	mediaType: string;
	uri: string;
	queueItemId: string;
	duration: number | null;
	position: number;
	positionAt: number;
	startedAt: number;
	endsAt: number | null;
	imageUrl: string | null;
	station: string | null;
};

type MaPlayer = {
	id: string;
	name: string;
	state: PlaybackState;
	powered: boolean | null;
	track: MaTrack | null;
	updatedAt: number;
};

export type MaNowPlayingSnapshot = {
	isPlaying: boolean;
	current: MaPlayer | null;
	players: MaPlayer[];
};

export function isMaSnapshot(value: unknown): value is MaNowPlayingSnapshot {
	if (!value || typeof value !== 'object') return false;
	const v = value as Record<string, unknown>;
	return (
		typeof v.isPlaying === 'boolean' &&
		(v.current === null || typeof v.current === 'object') &&
		Array.isArray(v.players)
	);
}

function str(v: unknown): string | null {
	return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function num(v: unknown): number | null {
	return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Same link the ListenBrainz endpoints build for a track. */
function musicbrainzSearch(name: string, artist: string): string {
	const quote = (v: string) => `"${v.replace(/["\\]/g, '')}"`;
	const query = artist
		? `recording:${quote(name)} AND artist:${quote(artist)}`
		: `recording:${quote(name)}`;
	return `https://musicbrainz.org/search?${new URLSearchParams({ query, type: 'recording', method: 'advanced' })}`;
}

function toTrack(t: MaTrack): NowPlayingTrack | null {
	const name = str(t.title);
	if (!name) return null;
	const artists = Array.isArray(t.artists)
		? t.artists.filter((a): a is string => typeof a === 'string' && a.trim() !== '')
		: [];
	const station = str(t.station);
	const artist = str(t.artist) ?? (artists.length ? artists.join(', ') : null) ?? station ?? '';
	const imageUrl = str(t.imageUrl);
	const duration = num(t.duration) || null;
	const position = num(t.position) ?? 0;
	const positionAt = num(t.positionAt) ?? 0;
	// The plugin's started_at comes from Music Assistant's last position sample, which on
	// resume is still the moment it paused, so it runs ahead by however long it was paused.
	// The position itself is right as of the event (`positionAt`), so anchor on that.
	const startedAt = positionAt ? positionAt - position : (num(t.startedAt) ?? 0);
	return {
		name,
		artist,
		album: str(t.album),
		url: musicbrainzSearch(name, artist),
		image: imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : null,
		version: str(t.version),
		artists,
		mediaType: str(t.mediaType) ?? 'unknown',
		station,
		duration,
		position,
		positionAt,
		startedAt,
		endsAt: duration && startedAt ? startedAt + duration : null
	};
}

/**
 * Maps a CMS snapshot to the site's shape. `nowSeconds` re-checks the CMS's
 * "stale playing" rule, since a pushed snapshot is not re-read when the track ends.
 */
export function fromMaSnapshot(
	snapshot: MaNowPlayingSnapshot,
	nowSeconds = Date.now() / 1000
): NowPlayingResponse {
	const player = snapshot.current;
	const track = player?.track ? toTrack(player.track) : null;
	if (!player || !track) return { isPlaying: false, state: 'idle', player: null, track: null };

	let state: PlaybackState = player.state;
	if (state === 'playing' && track.endsAt && nowSeconds > track.endsAt + ENDED_GRACE_SECONDS) {
		state = 'idle';
	}
	return {
		isPlaying: state === 'playing',
		state,
		player: str(player.name),
		track
	};
}

/** Seconds until `fromMaSnapshot` would turn a playing track idle; null when it never will. */
export function secondsUntilStale(
	snapshot: MaNowPlayingSnapshot,
	nowSeconds = Date.now() / 1000
): number | null {
	const p = snapshot.current;
	const endsAt = p?.track ? (toTrack(p.track)?.endsAt ?? null) : null;
	if (p?.state !== 'playing' || !endsAt) return null;
	return Math.max(0, endsAt + ENDED_GRACE_SECONDS - nowSeconds);
}

/** Elapsed seconds and duration of a live track, or null for streams and older payloads. */
export function trackProgress(
	track: NowPlayingTrack | null | undefined,
	isPlaying: boolean,
	nowMs = Date.now()
): { elapsed: number; duration: number; fraction: number } | null {
	const duration = track?.duration;
	if (!track || !duration || duration <= 0) return null;
	let elapsed: number;
	if (isPlaying && track.startedAt) elapsed = nowMs / 1000 - track.startedAt;
	else if (typeof track.position === 'number') elapsed = track.position;
	else return null;
	elapsed = Math.max(0, elapsed);
	// Well past the reported length means the length is wrong: show no bar rather than a stuck one.
	if (elapsed > duration + 5) return null;
	elapsed = Math.min(duration, elapsed);
	return { elapsed, duration, fraction: elapsed / duration };
}

/** `m:ss` (or `h:mm:ss`). */
export function formatClock(seconds: number): string {
	const s = Math.floor(seconds);
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const ss = String(s % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
