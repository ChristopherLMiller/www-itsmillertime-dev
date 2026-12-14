<script lang="ts">
	import { onDestroy } from 'svelte';
	import NowPlaying from '#lib/components/NowPlaying/index.ts';

	const origFetch = globalThis.fetch.bind(globalThis);
	globalThis.fetch = (
		input: Parameters<typeof globalThis.fetch>[0],
		init?: Parameters<typeof globalThis.fetch>[1]
	) => {
		if (String(input).includes('/api/music-assistant/now-playing')) {
			const now = Date.now() / 1000;
			const player = {
				id: 'example',
				name: 'Living room',
				state: 'playing',
				powered: true,
				updatedAt: now,
				track: {
					title: 'Example track',
					version: null,
					artist: 'Example artist',
					artists: ['Example artist'],
					album: 'Example album',
					mediaType: 'track',
					uri: 'library://track/1',
					queueItemId: '1',
					duration: 240,
					position: 60,
					positionAt: now,
					startedAt: now - 60,
					endsAt: now + 180,
					imageUrl: null,
					station: null
				}
			};
			return Promise.resolve(
				new Response(JSON.stringify({ isPlaying: true, current: player, players: [player] }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				})
			);
		}
		return origFetch(input, init);
	};

	onDestroy(() => {
		globalThis.fetch = origFetch;
	});
</script>

<NowPlaying showWhenIdle={true} refreshIntervalMs={600_000} />
