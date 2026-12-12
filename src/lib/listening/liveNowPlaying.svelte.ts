import type { NowPlayingResponse } from './types.ts';

/**
 * The latest now-playing pushed over /api/cms-events (see nowPlayingHub.server.ts).
 * Browser-only: it is set from the event stream, never during SSR.
 */
export const liveNowPlaying = $state<{ value: NowPlayingResponse | null; receivedAt: number }>({
	value: null,
	receivedAt: 0
});

export function setLiveNowPlaying(value: NowPlayingResponse): void {
	liveNowPlaying.value = value;
	liveNowPlaying.receivedAt = Date.now();
}

/** True when a live push arrived within `ms`, so fallback polling can skip a round. */
export function hasRecentLiveNowPlaying(ms: number): boolean {
	return liveNowPlaying.receivedAt > 0 && Date.now() - liveNowPlaying.receivedAt < ms;
}
