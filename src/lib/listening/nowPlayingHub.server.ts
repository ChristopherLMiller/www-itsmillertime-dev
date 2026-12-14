import { getPayloadApiBaseUrl } from '#lib/payload/api-base-url.server.ts';
import {
	MA_NOW_PLAYING_STREAM_PATH,
	fromMaSnapshot,
	isMaSnapshot,
	secondsUntilStale,
	type MaNowPlayingSnapshot
} from '#lib/listening/musicAssistant.ts';
import type { NowPlayingResponse } from '#lib/listening/types.ts';

/**
 * One upstream connection to the CMS's Music Assistant now-playing stream
 * (/api/music-assistant/now-playing/stream) for the whole site server. It is
 * open only while at least one browser is connected to /api/cms-events, and
 * every change it receives is pushed to every connected browser. Visitors never
 * talk to the CMS stream themselves.
 */

const RETRY_MS = 5_000;
const MAX_RETRY_MS = 60_000;
/** No bytes (the CMS pings every 25s) for this long means the connection is dead. */
const STALL_MS = 60_000;
/** Keep the upstream open briefly after the last browser leaves, so page reloads don't churn it. */
const LINGER_MS = 15_000;

type Listener = (data: NowPlayingResponse) => void;

const listeners = new Set<Listener>();
/** Subscribers that joined without a current answer: they get the next one even if unchanged. */
const awaitingFirst = new Set<Listener>();
let snapshot: MaNowPlayingSnapshot | null = null;
let last: NowPlayingResponse | null = null;
let lastKey = '';
/** True while the upstream is connected and `last` reflects it. */
let live = false;
let running = false;
let abort: AbortController | null = null;
let lingerTimer: ReturnType<typeof setTimeout> | null = null;
let staleTimer: ReturnType<typeof setTimeout> | null = null;

/** What the UI shows; a change in any of these is pushed. */
function keyOf(data: NowPlayingResponse): string {
	const t = data.track;
	return JSON.stringify([
		data.isPlaying,
		data.state,
		data.player,
		t?.name,
		t?.artist,
		t?.album,
		t?.image,
		t?.duration,
		// A seek or resume moves startedAt.
		data.isPlaying ? Math.round(t?.startedAt ?? 0) : t?.position
	]);
}

function send(listener: Listener, data: NowPlayingResponse): void {
	try {
		listener(data);
	} catch (error) {
		console.error('[now-playing] listener failed', error);
	}
}

function publish(data: NowPlayingResponse): void {
	const key = keyOf(data);
	if (key !== lastKey) {
		last = data;
		lastKey = key;
		awaitingFirst.clear();
		for (const listener of listeners) send(listener, data);
		return;
	}
	last = data;
	// Unchanged, but a browser that joined while we were reconnecting still needs it.
	const waiting = [...awaitingFirst];
	awaitingFirst.clear();
	for (const listener of waiting) if (listeners.has(listener)) send(listener, data);
}

/** A playing track with no further events turns idle after its end; re-map then. */
function scheduleStaleCheck(): void {
	if (staleTimer) clearTimeout(staleTimer);
	staleTimer = null;
	if (!snapshot) return;
	const seconds = secondsUntilStale(snapshot);
	if (seconds === null) return;
	staleTimer = setTimeout(
		() => {
			staleTimer = null;
			if (snapshot) publish(fromMaSnapshot(snapshot));
		},
		seconds * 1000 + 250
	);
}

function onSnapshot(json: string): void {
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch {
		return;
	}
	if (!isMaSnapshot(parsed)) return;
	snapshot = parsed;
	live = true;
	publish(fromMaSnapshot(parsed));
	scheduleStaleCheck();
}

/** Reads one SSE connection until it ends. Returns the server's `retry:` hint, if any. */
async function readStream(signal: AbortSignal): Promise<number | null> {
	const res = await fetch(`${getPayloadApiBaseUrl()}${MA_NOW_PLAYING_STREAM_PATH}`, {
		headers: { Accept: 'text/event-stream' },
		signal
	});
	if (!res.ok || !res.body) throw new Error(`stream responded ${res.status}`);

	const reader = res.body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	let retry: number | null = null;
	let stall: ReturnType<typeof setTimeout> | null = null;
	const armStall = () => {
		if (stall) clearTimeout(stall);
		stall = setTimeout(() => void reader.cancel().catch(() => {}), STALL_MS);
	};

	try {
		armStall();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			armStall();
			buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, '\n');
			let end: number;
			while ((end = buffer.indexOf('\n\n')) !== -1) {
				const block = buffer.slice(0, end);
				buffer = buffer.slice(end + 2);
				let event = 'message';
				const data: string[] = [];
				for (const line of block.split('\n')) {
					if (!line || line.startsWith(':')) continue;
					const colon = line.indexOf(':');
					const field = colon === -1 ? line : line.slice(0, colon);
					const val = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
					if (field === 'event') event = val;
					else if (field === 'data') data.push(val);
					else if (field === 'retry' && /^\d+$/.test(val)) retry = Number(val);
				}
				if (event === 'now-playing' && data.length) onSnapshot(data.join('\n'));
			}
		}
	} finally {
		if (stall) clearTimeout(stall);
	}
	return retry;
}

async function run(): Promise<void> {
	let failures = 0;
	let retryHint: number | null = null;
	while (listeners.size > 0) {
		abort = new AbortController();
		try {
			retryHint = (await readStream(abort.signal)) ?? retryHint;
			failures = 0;
		} catch (error) {
			if (abort.signal.aborted) break;
			failures++;
			if (failures === 1 || failures % 10 === 0) {
				console.warn('[now-playing] Music Assistant stream failed', error);
			}
		}
		live = false;
		if (listeners.size === 0 || abort.signal.aborted) break;
		const wait = Math.min(MAX_RETRY_MS, (retryHint ?? RETRY_MS) * 2 ** Math.min(failures, 4));
		await new Promise((resolve) => setTimeout(resolve, failures ? wait : (retryHint ?? RETRY_MS)));
	}
	abort = null;
	live = false;
	running = false;
	if (staleTimer) clearTimeout(staleTimer);
	staleTimer = null;
	// Someone may have subscribed while we were shutting down.
	if (listeners.size > 0) start();
}

function start(): void {
	if (running) return;
	running = true;
	void run();
}

function stop(): void {
	abort?.abort();
}

/** Calls `listener` with each now-playing change while subscribed. */
export function subscribeNowPlaying(listener: Listener): () => void {
	listeners.add(listener);
	if (lingerTimer) {
		clearTimeout(lingerTimer);
		lingerTimer = null;
	}
	if (live && last) listener(last);
	else awaitingFirst.add(listener);
	start();
	return () => {
		listeners.delete(listener);
		awaitingFirst.delete(listener);
		if (listeners.size === 0 && !lingerTimer) {
			lingerTimer = setTimeout(() => {
				lingerTimer = null;
				if (listeners.size === 0) stop();
			}, LINGER_MS);
		}
	};
}
