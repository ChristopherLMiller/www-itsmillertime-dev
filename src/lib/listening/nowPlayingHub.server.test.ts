import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NowPlayingResponse } from './types.ts';

vi.mock('#lib/payload/api-base-url.server.ts', () => ({
	getPayloadApiBaseUrl: () => 'https://cms.test/api'
}));

const track = (name: string) => ({
	name,
	artist: 'Movements',
	album: 'Feel Something',
	url: `https://musicbrainz.org/recording/${name}`,
	image: null
});

/** Queue of responses the mocked CMS returns, one per poll. */
let responses: NowPlayingResponse[] = [];
const fetchMock = vi.fn(async () => {
	const next = responses.length > 1 ? responses.shift()! : responses[0];
	return new Response(JSON.stringify(next), { status: 200 });
});

async function loadHub() {
	vi.resetModules();
	return import('./nowPlayingHub.server.ts');
}

/** Lets the poll's awaited fetch/json settle without advancing timers. */
async function flush() {
	for (let i = 0; i < 5; i++) await Promise.resolve();
	await vi.advanceTimersByTimeAsync(0);
}

describe('nowPlayingHub', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', fetchMock);
		fetchMock.mockClear();
		responses = [];
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('polls every 15s while idle and every 5s while playing', async () => {
		responses = [{ isPlaying: false, track: track('a') }];
		const { subscribeNowPlaying } = await loadHub();
		const unsubscribe = subscribeNowPlaying(() => {});
		await flush();
		expect(fetchMock).toHaveBeenCalledTimes(1);

		await vi.advanceTimersByTimeAsync(14_000);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1_000);
		expect(fetchMock).toHaveBeenCalledTimes(2);

		responses = [{ isPlaying: true, track: track('b') }];
		await vi.advanceTimersByTimeAsync(15_000);
		expect(fetchMock).toHaveBeenCalledTimes(3);
		await vi.advanceTimersByTimeAsync(5_000);
		expect(fetchMock).toHaveBeenCalledTimes(4);

		unsubscribe();
	});

	it('pushes only when what the UI shows changes', async () => {
		responses = [
			{ isPlaying: true, track: track('a') },
			{ isPlaying: true, track: track('a') },
			{ isPlaying: true, track: track('b') }
		];
		const { subscribeNowPlaying } = await loadHub();
		const seen: string[] = [];
		const unsubscribe = subscribeNowPlaying((d) => seen.push(d.track?.name ?? ''));
		await flush();
		await vi.advanceTimersByTimeAsync(5_000);
		await vi.advanceTimersByTimeAsync(5_000);
		expect(seen).toEqual(['a', 'b']);
		unsubscribe();
	});

	it('stops polling when the last subscriber leaves', async () => {
		responses = [{ isPlaying: true, track: track('a') }];
		const { subscribeNowPlaying } = await loadHub();
		const unsubscribe = subscribeNowPlaying(() => {});
		await flush();
		unsubscribe();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('replays the last answer to a new subscriber when it is fresh', async () => {
		responses = [{ isPlaying: true, track: track('a') }];
		const { subscribeNowPlaying } = await loadHub();
		const first = subscribeNowPlaying(() => {});
		await flush();
		const replayed = vi.fn();
		const second = subscribeNowPlaying(replayed);
		expect(replayed).toHaveBeenCalledWith(expect.objectContaining({ isPlaying: true }));
		first();
		second();
	});

	it('sends an unchanged answer to a subscriber that rejoins after the replay went stale', async () => {
		responses = [{ isPlaying: true, track: track('a') }];
		const { subscribeNowPlaying } = await loadHub();
		const first = subscribeNowPlaying(() => {});
		await flush();
		first();
		await vi.advanceTimersByTimeAsync(60_000);

		const rejoined = vi.fn();
		const second = subscribeNowPlaying(rejoined);
		expect(rejoined).not.toHaveBeenCalled();
		await flush();
		expect(rejoined).toHaveBeenCalledTimes(1);
		expect(rejoined).toHaveBeenCalledWith(expect.objectContaining({ isPlaying: true }));

		// Later unchanged polls stay quiet.
		await vi.advanceTimersByTimeAsync(5_000);
		expect(rejoined).toHaveBeenCalledTimes(1);
		second();
	});
});
