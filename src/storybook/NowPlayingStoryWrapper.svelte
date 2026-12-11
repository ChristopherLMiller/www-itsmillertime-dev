<script lang="ts">
	import { onDestroy } from 'svelte';
	import NowPlaying from '#lib/components/NowPlaying/index.ts';

	const origFetch = globalThis.fetch.bind(globalThis);
	globalThis.fetch = (
		input: Parameters<typeof globalThis.fetch>[0],
		init?: Parameters<typeof globalThis.fetch>[1]
	) => {
		if (String(input).includes('/api/listenbrainz/')) {
			return Promise.resolve(
				new Response(
					JSON.stringify({
						isPlaying: true,
						track: {
							name: 'Example track',
							artist: 'Example artist',
							album: 'Example album',
							url: 'https://example.com',
							image: null
						}
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				)
			);
		}
		return origFetch(input, init);
	};

	onDestroy(() => {
		globalThis.fetch = origFetch;
	});
</script>

<NowPlaying showWhenIdle={true} refreshIntervalMs={600_000} />
