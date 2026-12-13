import { getPayloadApiBaseUrl } from '#lib/payload/api-base-url.server.ts';
import { isNowPlayingResponse, type NowPlayingResponse } from '#lib/listening/types.ts';

/**
 * One adaptive now-playing poller for the whole site server. It runs only while
 * at least one browser is connected to /api/cms-events, checks the CMS every
 * 15s when nothing is playing and every 5s while something is, and pushes each
 * change to every connected browser. Visitors never poll ListenBrainz themselves.
 */

const IDLE_MS = 15_000;
const PLAYING_MS = 5_000;
const REQUEST_TIMEOUT_MS = 8_000;
/** A new subscriber gets the last answer right away only if it is this fresh. */
const REPLAY_MAX_AGE_MS = 30_000;

type Listener = (data: NowPlayingResponse) => void;

const listeners = new Set<Listener>();
/** Subscribers that joined without a fresh replay: they get the next answer even if unchanged. */
const awaitingFirst = new Set<Listener>();
let last: NowPlayingResponse | null = null;
let lastKey = '';
let lastAt = 0;
let running = false;

/** What the UI shows; a change in any of these is pushed. */
function keyOf(data: NowPlayingResponse): string {
	const t = data.track;
	return JSON.stringify([data.isPlaying, t?.name, t?.artist, t?.album, t?.image, t?.url]);
}

function broadcast(data: NowPlayingResponse): void {
	for (const listener of listeners) {
		try {
			listener(data);
		} catch (error) {
			console.error('[now-playing] listener failed', error);
		}
	}
}

async function poll(): Promise<void> {
	try {
		const res = await fetch(`${getPayloadApiBaseUrl()}/listenbrainz/now-playing`, {
			headers: { Accept: 'application/json' },
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
		});
		if (!res.ok) return;
		const data: unknown = await res.json();
		if (!isNowPlayingResponse(data)) return;
		lastAt = Date.now();
		const key = keyOf(data);
		if (key !== lastKey) {
			last = data;
			lastKey = key;
			awaitingFirst.clear();
			broadcast(data);
			return;
		}
		// Unchanged, but a browser reconnecting after a while (phone unlock) still needs it.
		const waiting = [...awaitingFirst];
		awaitingFirst.clear();
		for (const listener of waiting) {
			if (!listeners.has(listener)) continue;
			try {
				listener(data);
			} catch (error) {
				console.error('[now-playing] listener failed', error);
			}
		}
	} catch (error) {
		console.warn('[now-playing] poll failed', error);
	}
}

async function loop(): Promise<void> {
	while (listeners.size > 0) {
		await poll();
		if (listeners.size === 0) break;
		await new Promise((resolve) => setTimeout(resolve, last?.isPlaying ? PLAYING_MS : IDLE_MS));
	}
	running = false;
}

/** Calls `listener` with each now-playing change while subscribed. */
export function subscribeNowPlaying(listener: Listener): () => void {
	listeners.add(listener);
	if (last && Date.now() - lastAt < REPLAY_MAX_AGE_MS) listener(last);
	else awaitingFirst.add(listener);
	if (!running) {
		running = true;
		void loop();
	}
	return () => {
		listeners.delete(listener);
		awaitingFirst.delete(listener);
	};
}
