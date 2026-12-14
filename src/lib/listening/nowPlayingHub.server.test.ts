import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NowPlayingResponse } from './types.ts';

vi.mock('#lib/payload/api-base-url.server.ts', () => ({
	getPayloadApiBaseUrl: () => 'https://cms.test/api'
}));

function snapshot(title: string | null, state = 'playing', endsAt: number | null = null) {
	const now = Date.now() / 1000;
	const player = title
		? {
				id: 'p1',
				name: 'Living room',
				state,
				powered: true,
				updatedAt: now,
				track: {
					title,
					version: null,
					artist: 'Movements',
					artists: ['Movements'],
					album: 'Feel Something',
					mediaType: 'track',
					uri: `library://track/${title}`,
					queueItemId: title,
					duration: 200,
					position: 0,
					positionAt: now,
					startedAt: now,
					endsAt,
					imageUrl: 'https://cms.test/api/music-assistant/artwork/abc.jpg',
					station: null
				}
			}
		: null;
	return {
		isPlaying: Boolean(player) && state === 'playing',
		current: player,
		players: player ? [player] : []
	};
}

/** One fake SSE connection per fetch; `push` writes an event to the newest one. */
let streams: ReadableStreamDefaultController<Uint8Array>[] = [];
const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			streams.push(controller);
			init?.signal?.addEventListener('abort', () => {
				try {
					controller.error(new DOMException('aborted', 'AbortError'));
				} catch {
					// closed
				}
			});
		}
	});
	return new Response(body, { status: 200 });
});

function push(data: unknown) {
	streams
		.at(-1)!
		.enqueue(new TextEncoder().encode(`event: now-playing\ndata: ${JSON.stringify(data)}\n\n`));
}

async function loadHub() {
	vi.resetModules();
	return import('./nowPlayingHub.server.ts');
}

async function flush() {
	for (let i = 0; i < 5; i++) await Promise.resolve();
	await vi.advanceTimersByTimeAsync(0);
}

describe('nowPlayingHub', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', fetchMock);
		fetchMock.mockClear();
		streams = [];
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('opens one stream to the CMS and maps snapshots', async () => {
		const { subscribeNowPlaying } = await loadHub();
		const seen: NowPlayingResponse[] = [];
		const a = subscribeNowPlaying((d) => seen.push(d));
		const b = subscribeNowPlaying(() => {});
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(fetchMock.mock.calls[0][0]).toBe(
			'https://cms.test/api/music-assistant/now-playing/stream'
		);

		push(snapshot('a'));
		await flush();
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({
			isPlaying: true,
			state: 'playing',
			player: 'Living room',
			track: {
				name: 'a',
				artist: 'Movements',
				image: 'https://cms.test/api/music-assistant/artwork/abc.jpg',
				duration: 200
			}
		});
		a();
		b();
	});

	it('pushes only when what the UI shows changes', async () => {
		const { subscribeNowPlaying } = await loadHub();
		const seen: string[] = [];
		const unsubscribe = subscribeNowPlaying((d) => seen.push(`${d.track?.name}:${d.state}`));
		await flush();
		const first = snapshot('a');
		push(first);
		push(first);
		push(snapshot('a', 'paused'));
		push(snapshot('b'));
		await flush();
		expect(seen).toEqual(['a:playing', 'a:paused', 'b:playing']);
		unsubscribe();
	});

	it('replays the current answer to a new subscriber', async () => {
		const { subscribeNowPlaying } = await loadHub();
		const first = subscribeNowPlaying(() => {});
		await flush();
		push(snapshot('a'));
		await flush();
		const replayed = vi.fn();
		const second = subscribeNowPlaying(replayed);
		expect(replayed).toHaveBeenCalledWith(expect.objectContaining({ isPlaying: true }));
		first();
		second();
	});

	it('closes the stream after the last subscriber leaves and reopens for the next', async () => {
		const { subscribeNowPlaying } = await loadHub();
		const first = subscribeNowPlaying(() => {});
		await flush();
		push(snapshot('a'));
		await flush();
		first();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(fetchMock).toHaveBeenCalledTimes(1);

		const rejoined = vi.fn();
		const second = subscribeNowPlaying(rejoined);
		// The old answer may be stale, so it waits for the new connection's snapshot.
		expect(rejoined).not.toHaveBeenCalled();
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(2);
		push(snapshot('a'));
		await flush();
		expect(rejoined).toHaveBeenCalledTimes(1);
		second();
	});

	it('reconnects when the stream ends', async () => {
		const { subscribeNowPlaying } = await loadHub();
		const unsubscribe = subscribeNowPlaying(() => {});
		await flush();
		streams.at(-1)!.close();
		await flush();
		await vi.advanceTimersByTimeAsync(5_000);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		unsubscribe();
	});

	it('turns a playing track idle once it is well past its end', async () => {
		const { subscribeNowPlaying } = await loadHub();
		const seen: boolean[] = [];
		const unsubscribe = subscribeNowPlaying((d) => seen.push(d.isPlaying));
		await flush();
		// 200s track from position 0: idle 30s after it ends.
		push(snapshot('a'));
		await flush();
		expect(seen).toEqual([true]);
		await vi.advanceTimersByTimeAsync(229_000);
		expect(seen).toEqual([true]);
		await vi.advanceTimersByTimeAsync(2_000);
		expect(seen).toEqual([true, false]);
		unsubscribe();
	});
});

describe('fromMaSnapshot', () => {
	it('anchors progress on the event position, not the plugin started_at', async () => {
		const { fromMaSnapshot, trackProgress } = await import('./musicAssistant.ts');
		const s = snapshot('a');
		const t = s.current!.track;
		// Resumed at 10.5s after a 9s pause: started_at is 9s too early.
		t.position = 10.5;
		t.positionAt = 1_000;
		t.startedAt = 1_000 - 10.5 - 9;
		const mapped = fromMaSnapshot(s as Parameters<typeof fromMaSnapshot>[0], 1_002);
		expect(mapped.track?.startedAt).toBe(989.5);
		expect(trackProgress(mapped.track, true, 1_002_000)?.elapsed).toBeCloseTo(12.5);
	});
});
