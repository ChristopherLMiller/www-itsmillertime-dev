<script lang="ts">
	import { PUBLIC_PAYLOAD_API_ENDPOINT } from '$app/env/public';
	import Panel from '#lib/components/Panel/index.ts';
	import ActivityChart from '#lib/components/listening/ActivityChart.svelte';
	import HourHeatmap from '#lib/components/listening/HourHeatmap.svelte';
	import { formatCount, relativeTime } from '#lib/listening/format.ts';
	import {
		STATS_RANGES,
		type ListeningTrack,
		type NowPlayingResponse,
		type StatsEntry
	} from '#lib/listening/types.ts';
	import { onMount } from 'svelte';

	const { data } = $props();

	const NOW_PLAYING_URL = `${PUBLIC_PAYLOAD_API_ENDPOINT.replace(/\/$/, '')}/listenbrainz/now-playing`;
	const REFRESH_MS = 20_000;

	/** Polled on the client; starts from the server's answer. */
	let live = $state<NowPlayingResponse | null>(null);
	/** For relative times; the server's render uses the same starting value. */
	let now = $state(Date.now());
	let failedImages = $state<Record<string, true>>({});

	const nowPlaying = $derived(live ?? data.nowPlaying);
	const current = $derived<ListeningTrack | null>(
		nowPlaying?.track ?? data.recent?.listens[0] ?? null
	);
	const isPlaying = $derived(Boolean(nowPlaying?.isPlaying && nowPlaying.track));
	const stats = $derived(data.stats);
	const rangeInfo = $derived(STATS_RANGES.find((r) => r.value === data.range) ?? STATS_RANGES[1]);
	const statsReady = $derived(Boolean(stats?.artists || stats?.albums || stats?.tracks));
	const since = $derived(
		data.recent?.firstListenAt
			? new Date(data.recent.firstListenAt * 1000).toLocaleDateString('en-US', {
					month: 'long',
					year: 'numeric'
				})
			: null
	);

	const change = $derived.by(() => {
		const cur = stats?.listenCount;
		const prev = stats?.previousListenCount;
		if (cur == null || prev == null || !rangeInfo.previous) return null;
		if (prev === 0) return cur > 0 ? `${formatCount(prev)} ${rangeInfo.previous}` : null;
		const pct = Math.round(((cur - prev) / prev) * 100);
		const dir = pct >= 0 ? 'up' : 'down';
		return `${dir} ${Math.abs(pct)}% on ${rangeInfo.previous}`;
	});

	function topMax(entries: StatsEntry[] | null | undefined): number {
		return Math.max(1, ...(entries ?? []).map((e) => e.count));
	}

	function image(src: string | null | undefined): string | null {
		return src && !failedImages[src] ? src : null;
	}

	function markFailed(src: string | null | undefined) {
		if (src) failedImages = { ...failedImages, [src]: true };
	}

	async function refreshNowPlaying() {
		try {
			const res = await fetch(NOW_PLAYING_URL, {
				headers: { Accept: 'application/json' },
				cache: 'no-store'
			});
			if (res.ok) live = (await res.json()) as NowPlayingResponse;
		} catch {
			void 0;
		}
	}

	onMount(() => {
		const poll = setInterval(() => {
			now = Date.now();
			if (document.visibilityState === 'visible') void refreshNowPlaying();
		}, REFRESH_MS);
		const onVisible = () => {
			if (document.visibilityState === 'visible') void refreshNowPlaying();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			clearInterval(poll);
			document.removeEventListener('visibilitychange', onVisible);
		};
	});
</script>

<Panel hasBorder hasTexture={false}>
	<div class="listening-page">
		<header class="page-header">
			<h1>Listening</h1>
			<p class="lede font-oswald">
				{#if data.recent?.totalListens != null}
					<strong>{formatCount(data.recent.totalListens)}</strong> listens{since
						? ` since ${since}`
						: ''}
				{:else}
					My listening, tracked
				{/if}
				· via
				<a href="https://listenbrainz.org" target="_blank" rel="noreferrer">ListenBrainz</a>
			</p>
		</header>

		<!-- Now playing / last played -->
		{#if current}
			<section class="now" aria-labelledby="now-heading">
				<div class="now-art">
					{#if image(current.image)}
						<img
							src={current.image}
							alt={`Album art for ${current.album ?? current.name}`}
							onerror={() => markFailed(current.image)}
						/>
					{:else}
						<div class="art-placeholder" aria-hidden="true">♪</div>
					{/if}
				</div>
				<div class="now-details">
					<h2 id="now-heading" class="eyebrow">
						<span class="dot" class:playing={isPlaying} aria-hidden="true"></span>
						{isPlaying ? 'Now playing' : 'Last played'}
					</h2>
					<a class="now-track" href={current.url} target="_blank" rel="noreferrer">
						{current.name}
					</a>
					<p class="now-artist">{current.artist}</p>
					{#if current.album}
						<p class="now-album">{current.album}</p>
					{/if}
				</div>
			</section>
		{/if}

		<!-- Range + summary tiles -->
		<section class="stats" aria-labelledby="stats-heading">
			<div class="stats-head">
				<h2 id="stats-heading">Stats</h2>
				<nav class="ranges" aria-label="Stats range">
					{#each STATS_RANGES as r (r.value)}
						<a
							href={`?range=${r.value}`}
							class:active={r.value === data.range}
							aria-current={r.value === data.range ? 'page' : undefined}
							data-sveltekit-noscroll
							data-sveltekit-replacestate
						>
							{r.label}
						</a>
					{/each}
				</nav>
			</div>

			{#if !stats}
				<p class="notice">Couldn’t load stats from ListenBrainz right now. Try again shortly.</p>
			{:else}
				<div class="tiles">
					<div class="tile">
						<span class="tile-label">Listens</span>
						<span class="tile-value">{formatCount(stats.listenCount)}</span>
						{#if change}<span class="tile-note">{change}</span>{/if}
					</div>
					<div class="tile">
						<span class="tile-label">Artists</span>
						<span class="tile-value">{formatCount(stats.artistCount)}</span>
					</div>
					<div class="tile">
						<span class="tile-label">Albums</span>
						<span class="tile-value">{formatCount(stats.albumCount)}</span>
					</div>
					<div class="tile">
						<span class="tile-label">Tracks</span>
						<span class="tile-value">{formatCount(stats.trackCount)}</span>
					</div>
				</div>

				{#if !statsReady}
					<p class="notice">
						ListenBrainz hasn’t finished calculating stats for {rangeInfo.label.toLowerCase()} yet. It
						updates them about once a day, so check back soon.
					</p>
				{:else}
					<div class="charts">
						{#if stats.activity?.length}
							<div class="card">
								<h3>Listens over time</h3>
								<ActivityChart buckets={stats.activity} range={data.range} />
							</div>
						{/if}
						{#if stats.hourly}
							<div class="card">
								<h3>When I listen</h3>
								<HourHeatmap grid={stats.hourly} />
							</div>
						{/if}
					</div>

					<div class="tops">
						{#if stats.artists?.length}
							{@const max = topMax(stats.artists)}
							<div class="card">
								<h3>Top artists</h3>
								<ol class="ranked">
									{#each stats.artists as artist, i (artist.name)}
										<li>
											<span class="rank">{i + 1}</span>
											{#if image(artist.image)}
												<img
													class="thumb round"
													src={artist.image}
													alt=""
													loading="lazy"
													onerror={() => markFailed(artist.image)}
												/>
											{:else}
												<span class="thumb round placeholder" aria-hidden="true">♪</span>
											{/if}
											<span class="ranked-body">
												<a href={artist.url} target="_blank" rel="noreferrer">{artist.name}</a>
												<span class="meter" aria-hidden="true">
													<span style:width={`${(artist.count / max) * 100}%`}></span>
												</span>
											</span>
											<span class="plays">{formatCount(artist.count)}</span>
										</li>
									{/each}
								</ol>
							</div>
						{/if}

						{#if stats.tracks?.length}
							{@const max = topMax(stats.tracks)}
							<div class="card">
								<h3>Top tracks</h3>
								<ol class="ranked">
									{#each stats.tracks as track, i (`${track.artist}-${track.name}`)}
										<li>
											<span class="rank">{i + 1}</span>
											{#if image(track.image)}
												<img
													class="thumb"
													src={track.image}
													alt=""
													loading="lazy"
													onerror={() => markFailed(track.image)}
												/>
											{:else}
												<span class="thumb placeholder" aria-hidden="true">♪</span>
											{/if}
											<span class="ranked-body">
												<a href={track.url} target="_blank" rel="noreferrer">{track.name}</a>
												<span class="sub">{track.artist}</span>
												<span class="meter" aria-hidden="true">
													<span style:width={`${(track.count / max) * 100}%`}></span>
												</span>
											</span>
											<span class="plays">{formatCount(track.count)}</span>
										</li>
									{/each}
								</ol>
							</div>
						{/if}
					</div>

					{#if stats.albums?.length}
						<div class="card">
							<h3>Top albums</h3>
							<ol class="albums">
								{#each stats.albums as album (`${album.artist}-${album.name}`)}
									<li>
										<a href={album.url} target="_blank" rel="noreferrer">
											{#if image(album.image)}
												<img
													src={album.image}
													alt=""
													loading="lazy"
													onerror={() => markFailed(album.image)}
												/>
											{:else}
												<span class="cover-placeholder" aria-hidden="true">♪</span>
											{/if}
											<span class="album-name">{album.name}</span>
										</a>
										<span class="sub">{album.artist}</span>
										<span class="sub">
											{formatCount(album.count)}
											{album.count === 1 ? 'play' : 'plays'}
										</span>
									</li>
								{/each}
							</ol>
						</div>
					{/if}

					{#if stats.lastUpdated}
						<p class="updated font-oswald">
							ListenBrainz last updated these {relativeTime(stats.lastUpdated, now)}.
						</p>
					{/if}
				{/if}
			{/if}
		</section>

		<!-- Recent listens -->
		<section class="recent" aria-labelledby="recent-heading">
			<h2 id="recent-heading">Recent listens</h2>
			{#if !data.recent}
				<p class="notice">Couldn’t load recent listens from ListenBrainz right now.</p>
			{:else if !data.recent.listens.length}
				<p class="notice">No listens yet.</p>
			{:else}
				<ol class="recent-list">
					{#each data.recent.listens as listen, i (`${listen.listenedAt}-${i}`)}
						<li>
							{#if image(listen.image)}
								<img
									class="thumb"
									src={listen.image}
									alt=""
									loading="lazy"
									onerror={() => markFailed(listen.image)}
								/>
							{:else}
								<span class="thumb placeholder" aria-hidden="true">♪</span>
							{/if}
							<span class="recent-body">
								<a href={listen.url} target="_blank" rel="noreferrer">{listen.name}</a>
								<span class="sub">
									{listen.artist}{listen.album ? ` · ${listen.album}` : ''}
								</span>
							</span>
							<time
								class="when"
								datetime={listen.listenedAt
									? new Date(listen.listenedAt * 1000).toISOString()
									: undefined}
							>
								{relativeTime(listen.listenedAt, now)}
							</time>
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	</div>
</Panel>

<style lang="postcss">
	.listening-page {
		padding: clamp(0.9rem, 0.8rem + 0.8vw, 1.5rem);
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}

	.page-header {
		text-align: center;
		padding-bottom: 1rem;
		border-bottom: 3px solid var(--color-primary-darker);
	}

	.page-header h1 {
		font-family: var(--font-special-elite);
		font-size: var(--fs-l);
		color: var(--color-primary-darker);
		margin: 0;
	}

	.lede {
		margin: 0.4rem 0 0;
		color: var(--color-tertiary);
		letter-spacing: 0.03em;
	}

	.lede strong {
		color: var(--color-primary-darker);
	}

	h2 {
		font-family: var(--font-special-elite);
		font-size: var(--fs-s);
		color: var(--color-primary-darker);
		margin: 0 0 0.75rem;
	}

	h3 {
		font-family: var(--font-oswald);
		font-size: 0.85rem;
		text-transform: uppercase;
		letter-spacing: 0.12em;
		color: var(--color-tertiary-darker);
		margin: 0 0 0.9rem;
	}

	a {
		color: var(--color-primary-darker);
	}

	a:hover {
		color: var(--color-primary);
	}

	.sub {
		display: block;
		font-size: 0.85rem;
		color: var(--color-tertiary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.notice {
		margin: 0.75rem 0 0;
		padding: 0.75rem 1rem;
		border-left: 4px solid var(--color-secondary);
		background: var(--color-white-lightest);
		font-family: var(--font-oswald);
	}

	.card {
		background: var(--color-white-lightest);
		border: 1px solid color-mix(in oklch, var(--color-primary-darker) 35%, transparent);
		border-radius: 8px;
		padding: 1rem 1.1rem 1.1rem;
		min-width: 0;
	}

	/* Now playing */
	.now {
		display: grid;
		grid-template-columns: clamp(6.5rem, 22vw, 10rem) 1fr;
		gap: clamp(1rem, 3vw, 1.75rem);
		align-items: center;
		padding: clamp(0.9rem, 2vw, 1.25rem);
		background: var(--color-white-lightest);
		border: 2px solid var(--color-primary-darker);
		border-radius: 10px;
		box-shadow: var(--box-shadow-elev-1);
	}

	.now-art {
		aspect-ratio: 1;
		border-radius: 8px;
		overflow: hidden;
		border: 1px solid var(--color-primary-darker);
	}

	.now-art img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.art-placeholder,
	.cover-placeholder {
		width: 100%;
		height: 100%;
		display: grid;
		place-items: center;
		background: var(--color-secondary-lighter);
		color: var(--color-primary-darkest);
		font-size: 2rem;
	}

	.now-details {
		min-width: 0;
	}

	.eyebrow {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0 0 0.3rem;
		font-family: var(--font-oswald);
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.15em;
		color: var(--color-tertiary);
	}

	.dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 999px;
		background: var(--color-tertiary-lighter);
	}

	.dot.playing {
		background: var(--color-secondary);
		animation: pulse 1.6s ease-in-out infinite;
	}

	.now-track {
		display: block;
		font-family: var(--font-oswald);
		font-size: var(--fs-m);
		font-weight: 600;
		line-height: 1.1;
		text-decoration: none;
		overflow-wrap: anywhere;
	}

	.now-artist {
		margin: 0.35rem 0 0;
		font-family: var(--font-oswald);
		font-size: var(--fs-base);
		color: var(--color-tertiary-darker);
	}

	.now-album {
		margin: 0.15rem 0 0;
		font-family: var(--font-crimson-text);
		font-style: italic;
		color: var(--color-tertiary);
	}

	/* Stats */
	.stats-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.ranges {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}

	.ranges a {
		padding: 0.35rem 0.8rem;
		border: 2px solid var(--color-primary-darker);
		border-radius: 999px;
		font-family: var(--font-oswald);
		font-size: 0.85rem;
		text-decoration: none;
		color: var(--color-primary-darker);
		background: var(--color-white-lightest);
	}

	.ranges a:hover {
		background: var(--color-primary-lightest);
	}

	.ranges a.active {
		background: var(--color-primary-darker);
		color: var(--color-white-lightest);
	}

	.ranges a:focus-visible {
		outline: 2px solid var(--color-secondary);
		outline-offset: 2px;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 0.75rem;
		margin-top: 0.5rem;
	}

	.tile {
		display: flex;
		flex-direction: column;
		padding: 0.8rem 1rem;
		background: var(--color-white-lightest);
		border-top: 4px solid var(--color-primary-darker);
		border-radius: 6px;
	}

	.tile-label {
		font-family: var(--font-oswald);
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.12em;
		color: var(--color-tertiary);
	}

	.tile-value {
		font-family: var(--font-oswald);
		font-size: var(--fs-m);
		font-weight: 600;
		line-height: 1.15;
		color: var(--color-tertiary-darkest);
	}

	.tile-note {
		font-size: 0.8rem;
		color: var(--color-tertiary);
	}

	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: 1rem;
		margin-top: 1rem;
	}

	.tops {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: 1rem;
		margin: 1rem 0;
	}

	.ranked {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}

	.ranked li {
		display: grid;
		grid-template-columns: 1.4rem 2.5rem 1fr auto;
		gap: 0.6rem;
		align-items: center;
	}

	.rank {
		font-family: var(--font-oswald);
		font-size: 0.85rem;
		color: var(--color-tertiary);
		text-align: right;
	}

	.thumb {
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 4px;
		object-fit: cover;
		display: block;
	}

	.thumb.round {
		border-radius: 50%;
	}

	.thumb.placeholder {
		display: grid;
		place-items: center;
		background: var(--color-secondary-lighter);
		color: var(--color-primary-darkest);
	}

	.ranked-body,
	.recent-body {
		min-width: 0;
	}

	.ranked-body a,
	.recent-body a {
		display: block;
		font-family: var(--font-oswald);
		font-weight: 600;
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meter {
		display: block;
		height: 4px;
		margin-top: 0.3rem;
		background: color-mix(in oklch, var(--color-tertiary) 15%, transparent);
		border-radius: 999px;
		overflow: hidden;
	}

	.meter span {
		display: block;
		height: 100%;
		background: var(--color-primary);
		border-radius: 999px;
	}

	.plays {
		font-family: var(--font-oswald);
		font-size: 0.9rem;
		color: var(--color-tertiary-darker);
		font-variant-numeric: tabular-nums;
	}

	.albums {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
		gap: 0.9rem 0.75rem;
	}

	.albums li {
		min-width: 0;
	}

	.albums a {
		display: block;
		text-decoration: none;
	}

	.albums img,
	.albums .cover-placeholder {
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 6px;
		display: block;
		box-shadow: 0 2px 6px rgb(0 0 0 / 0.25);
		transition: transform 0.15s ease;
	}

	.albums a:hover img {
		transform: translateY(-2px);
	}

	.album-name {
		display: block;
		margin-top: 0.45rem;
		font-family: var(--font-oswald);
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.updated {
		margin: 0.75rem 0 0;
		font-size: 0.8rem;
		color: var(--color-tertiary);
		text-align: right;
	}

	/* Recent */
	.recent-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: 0.25rem 1.5rem;
	}

	.recent-list li {
		display: grid;
		grid-template-columns: 2.5rem 1fr auto;
		gap: 0.7rem;
		align-items: center;
		padding: 0.45rem 0;
		border-bottom: 1px dashed color-mix(in oklch, var(--color-tertiary) 30%, transparent);
	}

	.when {
		font-family: var(--font-oswald);
		font-size: 0.8rem;
		color: var(--color-tertiary);
		white-space: nowrap;
	}

	@keyframes pulse {
		0% {
			box-shadow: 0 0 0 0 color-mix(in oklch, var(--color-secondary) 70%, transparent);
		}
		70% {
			box-shadow: 0 0 0 7px transparent;
		}
		100% {
			box-shadow: 0 0 0 0 transparent;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.dot.playing {
			animation: none;
		}

		.albums img {
			transition: none;
		}
	}
</style>
