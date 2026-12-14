<script lang="ts">
	import { PUBLIC_PAYLOAD_API_ENDPOINT } from '$app/env/public';
	import { invalidate } from '$app/navigation';
	import ActivityChart from '#lib/components/listening/ActivityChart.svelte';
	import HourHeatmap from '#lib/components/listening/HourHeatmap.svelte';
	import MarqueeLights from '#lib/components/listening/MarqueeLights.svelte';
	import { formatCount, relativeTime } from '#lib/listening/format.ts';
	import { hasRecentLiveNowPlaying, liveNowPlaying } from '#lib/listening/liveNowPlaying.svelte.ts';
	import {
		MA_NOW_PLAYING_PATH,
		formatClock,
		fromMaSnapshot,
		isMaSnapshot,
		trackProgress
	} from '#lib/listening/musicAssistant.ts';
	import {
		LISTENING_DEPENDENCY,
		STATS_RANGES,
		type ListeningTrack,
		type NowPlayingResponse,
		type StatsEntry
	} from '#lib/listening/types.ts';
	import { onMount } from 'svelte';

	const { data } = $props();

	const NOW_PLAYING_URL = `${PUBLIC_PAYLOAD_API_ENDPOINT.replace(/\/$/, '')}${MA_NOW_PLAYING_PATH}`;
	/** Fallback only: changes normally arrive live over /api/cms-events. */
	const REFRESH_MS = 60_000;
	/** Polaroid tilt by position, so the album wall looks hand-placed. */
	const TILTS = [-2.2, 1.4, -0.8, 2, -1.6, 0.9, 1.8, -1.2];

	/** Live pushes or fallback polls; starts from the server's answer. */
	let live = $state<NowPlayingResponse | null>(null);
	/** Last track seen, to refresh recent listens when a new one starts. */
	let lastTrackKey: string | null = null;
	/** For relative times; the server's render uses the same starting value. */
	let now = $state(Date.now());
	let failedImages = $state<Record<string, true>>({});

	const nowPlaying = $derived(live ?? data.nowPlaying);
	const isPlaying = $derived(Boolean(nowPlaying?.isPlaying && nowPlaying.track));
	/** Paused in Music Assistant: the track is still loaded, though it may not be scrobbled yet. */
	const isPaused = $derived(Boolean(nowPlaying?.state === 'paused' && nowPlaying.track));
	/** The live Music Assistant track, while it is playing or paused. */
	const liveTrack = $derived(isPlaying || isPaused ? (nowPlaying?.track ?? null) : null);
	/** Idle or offline: the last listen ListenBrainz recorded ("Last spun"). */
	const current = $derived<ListeningTrack | null>(
		liveTrack ?? data.recent?.listens[0] ?? nowPlaying?.track ?? null
	);
	let clockMs = $state(Date.now());
	const progress = $derived(trackProgress(liveTrack, isPlaying, clockMs));
	/** Tuning-dial scale: a tick every 10% of the track. */
	const DIAL_TICKS = [10, 20, 30, 40, 50, 60, 70, 80, 90];
	const playbackNote = $derived.by(() => {
		if (!liveTrack) return null;
		const parts: string[] = [];
		if (liveTrack.mediaType === 'radio' && liveTrack.station) parts.push(liveTrack.station);
		return parts.length ? parts.join(' · ') : null;
	});

	$effect(() => {
		if (!isPlaying) return;
		clockMs = Date.now();
		const id = setInterval(() => (clockMs = Date.now()), 1000);
		return () => clearInterval(id);
	});
	const stats = $derived(data.stats);
	const rangeInfo = $derived(STATS_RANGES.find((r) => r.value === data.range) ?? STATS_RANGES[1]);
	const statsReady = $derived(Boolean(stats?.artists || stats?.albums || stats?.tracks));
	const since = $derived(
		data.recent?.firstListenAt
			? new Date(data.recent.firstListenAt * 1000).toLocaleDateString('en-US', {
					month: 'short',
					year: 'numeric'
				})
			: null
	);

	const change = $derived.by(() => {
		const cur = stats?.listenCount;
		const prev = stats?.previousListenCount;
		if (cur == null || prev == null || !rangeInfo.previous) return null;
		if (prev === 0) return cur > 0 ? `none ${rangeInfo.previous}` : null;
		const pct = Math.round(((cur - prev) / prev) * 100);
		return `${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs ${rangeInfo.previous}`;
	});

	const tiles = $derived([
		{ label: 'Listens', value: stats?.listenCount ?? null, note: change },
		{ label: 'Artists', value: stats?.artistCount ?? null, note: null },
		{ label: 'Albums', value: stats?.albumCount ?? null, note: null },
		{ label: 'Tracks', value: stats?.trackCount ?? null, note: null }
	]);

	function topMax(entries: StatsEntry[] | null | undefined): number {
		return Math.max(1, ...(entries ?? []).map((e) => e.count));
	}

	function image(src: string | null | undefined): string | null {
		return src && !failedImages[src] ? src : null;
	}

	function markFailed(src: string | null | undefined) {
		if (src) failedImages = { ...failedImages, [src]: true };
	}

	/**
	 * Splits text into words of marquee letter tiles. Each tile gets a slight, stable tilt
	 * and sideways nudge (slotted by hand, not random per render, so SSR and hydration
	 * agree) and an order for the slot-in animation.
	 */
	function tileWords(text: string) {
		let order = 0;
		return text
			.split(/\s+/)
			.filter(Boolean)
			.map((word) =>
				Array.from(word, (char) => {
					const seed = (order * 37 + char.charCodeAt(0) * 11) % 9;
					return {
						char,
						tilt: `${(seed - 4) * 0.18}deg`,
						nudge: `${((seed * 5) % 3) - 1}px`,
						order: order++
					};
				})
			);
	}

	function plays(n: number): string {
		return `${formatCount(n)} ${n === 1 ? 'play' : 'plays'}`;
	}

	function trackKey(np: NowPlayingResponse | null): string {
		return np?.track ? `${np.track.artist}\u0000${np.track.name}` : '';
	}

	function apply(np: NowPlayingResponse) {
		live = np;
		const key = trackKey(np);
		lastTrackKey ??= trackKey(data.nowPlaying);
		if (key && key !== lastTrackKey) {
			// The previous track has likely been scrobbled by now; pull it into recent listens.
			void invalidate(LISTENING_DEPENDENCY);
		}
		lastTrackKey = key;
	}

	// Live pushes from Music Assistant, relayed by the site server (see nowPlayingHub.server.ts).
	$effect(() => {
		const pushed = liveNowPlaying.value;
		if (liveNowPlaying.receivedAt && pushed) apply(pushed);
	});

	async function refreshNowPlaying() {
		const startedAt = Date.now();
		try {
			const res = await fetch(NOW_PLAYING_URL, {
				headers: { Accept: 'application/json' },
				cache: 'no-store'
			});
			if (!res.ok || liveNowPlaying.receivedAt > startedAt) return;
			const body: unknown = await res.json();
			if (isMaSnapshot(body) && liveNowPlaying.receivedAt <= startedAt) {
				apply(fromMaSnapshot(body));
			}
		} catch {
			void 0;
		}
	}

	onMount(() => {
		const poll = setInterval(() => {
			now = Date.now();
			if (document.visibilityState === 'visible' && !hasRecentLiveNowPlaying(REFRESH_MS)) {
				void refreshNowPlaying();
			}
		}, REFRESH_MS);
		const onVisible = () => {
			if (document.visibilityState === 'visible' && !hasRecentLiveNowPlaying(20_000)) {
				void refreshNowPlaying();
			}
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			clearInterval(poll);
			document.removeEventListener('visibilitychange', onVisible);
		};
	});
</script>

{#snippet clockTiles(text: string)}
	<!-- Tilt by position only, so digits don't wobble as they tick. -->
	<span class="tiles clock" aria-hidden="true">
		{#each text.split(' ') as word, w (w)}
			<span class="word">
				{#each Array.from(word) as char, c (c)}
					{@const i = w * 8 + c}
					<span
						class="tile"
						style:--tilt={`${(((i * 5) % 9) - 4) * 0.18}deg`}
						style:--nudge={`${(i % 3) - 1}px`}
						style:--i={i}
					>
						{char}
					</span>
				{/each}
			</span>
		{/each}
	</span>
{/snippet}

{#snippet letters(text: string)}
	<span class="tiles" aria-hidden="true">
		{#each tileWords(text) as word, w (w)}
			<span class="word">
				{#each word as tile, c (c)}
					<span
						class="tile"
						style:--tilt={tile.tilt}
						style:--nudge={tile.nudge}
						style:--i={tile.order}
					>
						{tile.char}
					</span>
				{/each}
			</span>
		{/each}
	</span>
{/snippet}

<div class="listening">
	<!-- Hero: the record on the marquee, lit by chasing bulbs -->
	<section class="hero" aria-labelledby="listening-title">
		<MarqueeLights />
		<div class="hero-inner">
			{#if current}
				<div class="sleeve-wrap" class:spinning={isPlaying}>
					<div class="record" aria-hidden="true">
						<div class="disc">
							<div
								class="label"
								style:background-image={image(current.image)
									? `url("${current.image}")`
									: undefined}
							></div>
						</div>
						<div class="sheen"></div>
					</div>
					<div class="sleeve">
						{#if image(current.image)}
							<img
								src={current.image}
								alt={`Album art for ${current.album ?? current.name}`}
								onerror={() => markFailed(current.image)}
							/>
						{:else}
							<div class="sleeve-blank" aria-hidden="true">♪</div>
						{/if}
					</div>
				</div>
			{/if}

			<div class="hero-text">
				<!-- The site header shows the visible page title; this one is for assistive tech. -->
				<h1 id="listening-title" class="sr-only">Listening</h1>
				<!-- Changeable marquee letters; re-hung one by one when the track changes. -->
				{#key current ? `${current.artist}\u0000${current.name}` : ''}
					<div class="letterboard">
						{#if current}
							{@const status = isPlaying ? 'Now spinning' : isPaused ? 'Paused' : 'Last spun'}
							<p class="line status">
								<span class="dot" class:playing={isPlaying} aria-hidden="true"></span>
								<span class="sr-only">{status}</span>
								{@render letters(status)}
							</p>
							<a class="line track" href={current.url} target="_blank" rel="noreferrer">
								<span class="sr-only">{current.name}</span>
								{@render letters(current.name)}
							</a>
							<p class="line artist">
								<span class="sr-only">{current.artist}</span>
								{@render letters(current.artist)}
							</p>
							{#if current.album}
								<p class="line album">
									<span class="sr-only">{current.album}</span>
									{@render letters(current.album)}
								</p>
							{/if}
							<!-- Bottom row of the board: elapsed and length in tiles, a tuning dial
							     between them. Always there, so the board keeps its height; empty while
							     paused, idle or on a stream with no length. -->
							<div class="line showtime" class:inactive={!isPlaying || !progress}>
								{@render clockTiles(progress ? formatClock(progress.elapsed) : '0:00')}
								<!-- Tuning-dial face: a tick every 10%, and a needle sweeping across. -->
								<div
									class="dial"
									role={progress ? 'progressbar' : undefined}
									aria-hidden={progress ? undefined : 'true'}
									aria-label={progress ? 'Track progress' : undefined}
									aria-valuemin={progress ? 0 : undefined}
									aria-valuemax={progress ? Math.round(progress.duration) : undefined}
									aria-valuenow={progress ? Math.round(progress.elapsed) : undefined}
									aria-valuetext={progress
										? `${formatClock(progress.elapsed)} of ${formatClock(progress.duration)}`
										: undefined}
								>
									{#each DIAL_TICKS as tick (tick)}
										<span class="tick" style:left={`${tick}%`}></span>
									{/each}
									<span class="needle" style:left={`${(progress?.fraction ?? 0) * 100}%`}></span>
								</div>
								{@render clockTiles(progress ? formatClock(progress.duration) : '0:00')}
							</div>
						{:else}
							<p class="line artist">
								<span class="sr-only">Nothing on the turntable right now.</span>
								{@render letters('Nothing on the turntable right now')}
							</p>
						{/if}
					</div>
				{/key}
				<!-- Radio: the station, under the board. -->
				{#if playbackNote}
					<p class="playback-note">{playbackNote}</p>
				{/if}
			</div>

			{#if data.recent?.totalListens != null}
				<div class="odometer">
					<span class="odometer-value">{formatCount(data.recent.totalListens)}</span>
					<span class="odometer-label">listens{since ? ` since ${since}` : ''}</span>
					<a href="https://listenbrainz.org" target="_blank" rel="noreferrer">via ListenBrainz</a>
				</div>
			{/if}
		</div>
	</section>

	<!-- Stats -->
	<section class="block" aria-labelledby="stats-heading">
		<div class="block-head">
			<h2 id="stats-heading" class="tape">The numbers</h2>
			<nav class="ranges" aria-label="Stats range">
				{#each STATS_RANGES as r (r.value)}
					<a
						href={`?range=${r.value}`}
						class="tape small"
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
			<p class="note">Couldn’t reach ListenBrainz just now. Try again in a bit.</p>
		{:else}
			<div class="tickets">
				{#each tiles as tile (tile.label)}
					<div class="ticket">
						<span class="ticket-label">{tile.label}</span>
						<span class="ticket-value">{formatCount(tile.value)}</span>
						<span class="ticket-note">{tile.note ?? rangeInfo.label}</span>
					</div>
				{/each}
			</div>

			{#if !statsReady}
				<p class="note">
					ListenBrainz is still crunching {rangeInfo.label.toLowerCase()}. It updates stats about
					once a day, so check back soon.
				</p>
			{:else}
				<div class="charts">
					{#if stats.activity?.length}
						<div class="paper graph taped">
							<h3>Listens over time</h3>
							<ActivityChart buckets={stats.activity} range={data.range} />
						</div>
					{/if}
					{#if stats.hourly}
						<div class="paper graph taped tilt-right">
							<h3>When I listen</h3>
							<HourHeatmap grid={stats.hourly} />
						</div>
					{/if}
				</div>
			{/if}
		{/if}
	</section>

	{#if stats && statsReady}
		<!-- Top albums: the polaroid wall -->
		{#if stats.albums?.length}
			<section class="block" aria-labelledby="albums-heading">
				<div class="block-head">
					<h2 id="albums-heading" class="tape">On repeat</h2>
				</div>
				<ol class="wall">
					{#each stats.albums as album, i (`${album.artist}-${album.name}`)}
						<li style:--tilt={`${TILTS[i % TILTS.length]}deg`}>
							<a class="polaroid" href={album.url} target="_blank" rel="noreferrer">
								<span class="sticker">{i + 1}</span>
								{#if image(album.image)}
									<img
										src={album.image}
										alt=""
										loading="lazy"
										onerror={() => markFailed(album.image)}
									/>
								{:else}
									<span class="polaroid-blank" aria-hidden="true">♪</span>
								{/if}
								<span class="caption">{album.name}</span>
								<span class="caption-sub">{album.artist} · {plays(album.count)}</span>
							</a>
						</li>
					{/each}
				</ol>
			</section>
		{/if}

		<!-- Top artists + tracks -->
		<section class="lists" aria-label="Top artists and tracks">
			{#if stats.artists?.length}
				{@const max = topMax(stats.artists)}
				<div class="paper lined">
					<h2 class="hand">Top artists</h2>
					<ol class="ranked">
						{#each stats.artists as artist, i (artist.name)}
							<li>
								<span class="rank">{i + 1}.</span>
								{#if image(artist.image)}
									<img
										class="pin"
										src={artist.image}
										alt=""
										loading="lazy"
										onerror={() => markFailed(artist.image)}
									/>
								{:else}
									<span class="pin blank" aria-hidden="true">♪</span>
								{/if}
								<span class="ranked-body">
									<a href={artist.url} target="_blank" rel="noreferrer">{artist.name}</a>
									<span class="marker" aria-hidden="true">
										<span style:width={`${(artist.count / max) * 100}%`}></span>
									</span>
								</span>
								<span class="count">{formatCount(artist.count)}</span>
							</li>
						{/each}
					</ol>
				</div>
			{/if}

			{#if stats.tracks?.length}
				{@const max = topMax(stats.tracks)}
				<div class="paper lined cassette">
					<h2 class="hand">Top tracks</h2>
					<ol class="ranked">
						{#each stats.tracks as track, i (`${track.artist}-${track.name}`)}
							<li>
								<span class="rank">{i + 1}.</span>
								{#if image(track.image)}
									<img
										class="pin square"
										src={track.image}
										alt=""
										loading="lazy"
										onerror={() => markFailed(track.image)}
									/>
								{:else}
									<span class="pin square blank" aria-hidden="true">♪</span>
								{/if}
								<span class="ranked-body">
									<a href={track.url} target="_blank" rel="noreferrer">{track.name}</a>
									<span class="by">{track.artist}</span>
									<span class="marker" aria-hidden="true">
										<span style:width={`${(track.count / max) * 100}%`}></span>
									</span>
								</span>
								<span class="count">{formatCount(track.count)}</span>
							</li>
						{/each}
					</ol>
				</div>
			{/if}
		</section>

		{#if stats.lastUpdated}
			<p class="fineprint">
				Stats as of {relativeTime(stats.lastUpdated, now).toLowerCase()} · ListenBrainz refreshes them
				daily
			</p>
		{/if}
	{/if}

	<!-- Recent listens: the receipt -->
	<section class="block" aria-labelledby="recent-heading">
		<div class="receipt-wrap">
			<div class="receipt">
				<h2 id="recent-heading" class="receipt-title">Played lately</h2>
				<p class="receipt-sub">
					*** {formatCount(data.recent?.listens.length ?? 0)} most recent ***
				</p>
				{#if !data.recent}
					<p class="receipt-empty">Couldn’t reach ListenBrainz just now.</p>
				{:else if !data.recent.listens.length}
					<p class="receipt-empty">No listens yet.</p>
				{:else}
					<ol class="receipt-list">
						{#each data.recent.listens as listen, i (`${listen.listenedAt}-${i}`)}
							<li>
								{#if image(listen.image)}
									<img
										src={listen.image}
										alt=""
										loading="lazy"
										onerror={() => markFailed(listen.image)}
									/>
								{:else}
									<span class="receipt-blank" aria-hidden="true">♪</span>
								{/if}
								<span class="receipt-body">
									<a href={listen.url} target="_blank" rel="noreferrer">{listen.name}</a>
									<span class="by">{listen.artist}{listen.album ? ` · ${listen.album}` : ''}</span>
								</span>
								<time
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
				<p class="receipt-foot">Thank you for listening</p>
			</div>
		</div>
	</section>
</div>

<style lang="postcss">
	.listening {
		--paper: #fefdf8;
		--paper-edge: #f0ede3;
		--ink: #2f2b25;
		--ink-soft: #5d574d;
		--vinyl: #141312;
		--band: #1d1b19;

		display: flex;
		flex-direction: column;
		gap: clamp(2rem, 4vw, 3.25rem);
		padding: clamp(0.75rem, 2vw, 1.5rem) clamp(0.5rem, 2vw, 1rem) 3rem;
		color: var(--ink);
	}

	a {
		color: inherit;
	}

	/* ---------- Hero ---------- */
	.hero {
		position: relative;
		background: var(--band);
		color: var(--color-white-lightest);
		border-radius: 4px;
		box-shadow: var(--box-shadow-elev-1);
		padding: 2.5rem clamp(1.75rem, 4vw, 3.25rem);
		overflow: hidden;
	}

	/* Painted trim just inside the bulbs. */
	.hero::before {
		content: '';
		position: absolute;
		inset: 1.55rem;
		border: 1px solid rgb(240 180 67 / 0.28);
		border-radius: 2px;
		pointer-events: none;
	}

	.hero-inner {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: clamp(1.25rem, 4vw, 3rem);
	}

	.sleeve-wrap {
		--size: clamp(9rem, 22vw, 14.5rem);
		position: relative;
		width: calc(var(--size) * 1.55);
		height: var(--size);
	}

	.sleeve {
		position: absolute;
		inset: 0 auto 0 0;
		width: var(--size);
		height: var(--size);
		z-index: 1;
		box-shadow:
			0.4rem 0.6rem 1.4rem rgb(0 0 0 / 0.55),
			inset 0 0 0 1px rgb(255 255 255 / 0.06);
	}

	.sleeve img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.sleeve-blank {
		width: 100%;
		height: 100%;
		display: grid;
		place-items: center;
		background: var(--color-primary-darker);
		color: var(--color-white-lightest);
		font-size: 3rem;
	}

	.record {
		position: absolute;
		top: 4%;
		left: calc(var(--size) * 0.6);
		width: calc(var(--size) * 0.92);
		height: calc(var(--size) * 0.92);
	}

	.disc {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background:
			radial-gradient(circle at center, transparent 0 31%, rgb(0 0 0 / 0.5) 31.5%, transparent 33%),
			repeating-radial-gradient(circle at center, var(--vinyl) 0 1.5px, #22201e 1.5px 3px);
		box-shadow:
			0 0 0 2px #0b0a0a,
			0.3rem 0.5rem 1.2rem rgb(0 0 0 / 0.6);
	}

	.label {
		position: absolute;
		inset: 33%;
		border-radius: 50%;
		background: var(--color-primary) center / cover no-repeat;
		box-shadow: 0 0 0 2px rgb(0 0 0 / 0.35);
	}

	/* Spindle hole */
	.label::after {
		content: '';
		position: absolute;
		inset: 44%;
		border-radius: 50%;
		background: var(--band);
	}

	.sheen {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: conic-gradient(
			from 30deg,
			transparent 0 8%,
			rgb(255 255 255 / 0.09) 12%,
			transparent 18% 50%,
			rgb(255 255 255 / 0.07) 62%,
			transparent 68%
		);
		pointer-events: none;
	}

	.spinning .disc {
		animation: spin 1.8s linear infinite;
	}

	.hero-text {
		min-width: 0;
	}

	.playback-note {
		margin: 0.75rem 0 0;
		font-family: var(--font-oswald);
		font-size: 0.8rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: rgb(255 255 255 / 0.75);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
		border: 0;
	}

	/* ---------- Marquee letterboard ---------- */
	/*
	 * Dark track rails run edge to edge across a backlit panel. Letter tiles sit in the
	 * channels between rails, their top and bottom edges tucked behind them; a wrapped
	 * line gets a track per row.
	 */
	.letterboard {
		--rail: 0.42rem;
		--pad: clamp(0.75rem, 2vw, 1.25rem);
		position: relative;
		display: flex;
		flex-direction: column;
		padding: 0 var(--pad);
		border: 0.4rem solid #26211d;
		border-radius: 3px;
		/* Backlit milk-glass panel, brightest at the middle. */
		background: radial-gradient(ellipse at 50% 40%, #fffcf0 0 35%, #f1e8d0 75%, #ddd0b0);
		box-shadow:
			inset 0 0 1.25rem rgb(120 90 40 / 0.25),
			0 0 0 1px rgb(240 180 67 / 0.35),
			0 0 2rem rgb(255 200 110 / 0.18);
		overflow: hidden;
	}

	.line {
		/* Channel height between rails, and how far tiles slip behind each rail. */
		--channel: 1.2em;
		--tuck: 0.09em;
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0 calc(-1 * var(--pad));
		padding: var(--rail) var(--pad) 0;
		text-decoration: none;
	}

	.line:last-child {
		padding-bottom: var(--rail);
	}

	/* The rails, drawn over the tiles so their edges sit behind the lips. */
	.line::after {
		content: '';
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: repeating-linear-gradient(
			to bottom,
			#4a433c 0,
			#2a2521 1px,
			#1d1916 calc(var(--rail) - 1px),
			#0e0c0a var(--rail),
			rgb(0 0 0 / 0.22) var(--rail),
			transparent calc(var(--rail) + 0.18em),
			transparent calc(var(--rail) + var(--channel))
		);
	}

	.tiles {
		display: flex;
		flex-wrap: wrap;
		gap: var(--rail) 0.45em;
	}

	.word {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--rail) 1px;
	}

	.tile {
		display: inline-grid;
		place-items: center;
		min-width: 0.7em;
		height: calc(var(--channel) + 2 * var(--tuck));
		margin: calc(-1 * var(--tuck)) 0;
		padding: 0 0.06em;
		font-family: var(--font-oswald);
		font-weight: 700;
		line-height: 1;
		text-transform: uppercase;
		color: #171412;
		/* Clear plastic letter card catching the backlight. */
		background: linear-gradient(rgb(255 255 255 / 0.6), rgb(255 255 255 / 0.15));
		box-shadow:
			inset 1px 0 0 rgb(255 255 255 / 0.5),
			inset -1px 0 0 rgb(0 0 0 / 0.1),
			1px 0 2px rgb(0 0 0 / 0.12);
		transform: translateX(var(--nudge)) rotate(var(--tilt));
		animation: slot-in 0.3s ease-out both;
		animation-delay: calc(min(var(--i), 40) * 22ms);
	}

	/* Pressed in from the front of the board. */
	@keyframes slot-in {
		from {
			opacity: 0;
			transform: translateX(var(--nudge)) scale(1.18);
		}
	}

	.status {
		font-size: clamp(1rem, 0.9rem + 0.4vw, 1.2rem);
	}

	.status .tile {
		color: #b3261e;
	}

	.dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 999px;
		background: var(--color-tertiary);
	}

	.dot.playing {
		background: var(--color-secondary);
		animation: pulse 1.6s ease-in-out infinite;
	}

	.track {
		font-size: clamp(1.75rem, 1.2rem + 2vw, 2.8rem);
	}

	.track:hover .tile {
		color: var(--color-primary-darker);
	}

	.track:focus-visible {
		outline: 2px solid var(--color-secondary);
		outline-offset: 3px;
	}

	.artist {
		font-size: clamp(1.35rem, 1rem + 1vw, 1.8rem);
	}

	.album {
		font-size: clamp(1.1rem, 0.95rem + 0.5vw, 1.35rem);
	}

	.album .tile {
		color: #3d3832;
	}

	/* ---------- Showtime row: elapsed / length in tiles ---------- */
	.showtime {
		font-size: clamp(1rem, 0.9rem + 0.4vw, 1.2rem);
		gap: 0.6rem;
	}

	.clock .tile {
		font-variant-numeric: tabular-nums;
		color: #3d3832;
	}

	/* A radio tuning dial: backlit glass, printed scale, red needle. */
	.dial {
		position: relative;
		flex: 1;
		min-width: 4rem;
		align-self: stretch;
		margin: 0.1em 0;
		border-radius: 2px;
		background: linear-gradient(#fdf5d8, #f0dca2);
		box-shadow:
			inset 0 0 0 1px rgb(23 20 18 / 0.5),
			inset 0 0 0.5em rgb(170 120 40 / 0.35);
	}

	/* The scale's baseline. */
	.dial::before {
		content: '';
		position: absolute;
		left: 0.3em;
		right: 0.3em;
		bottom: 0.18em;
		height: 1px;
		background: #3d3832;
	}

	/* A small tick at every 1%; the 10% ticks sit on top. */
	.dial::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0.18em;
		height: 0.18em;
		background: repeating-linear-gradient(
			to right,
			transparent 0 calc(1% - 1px),
			rgb(61 56 50 / 0.7) calc(1% - 1px) 1%
		);
		pointer-events: none;
	}

	.tick {
		position: absolute;
		bottom: 0.18em;
		width: 1.5px;
		height: 0.4em;
		background: #3d3832;
		transform: translateX(-50%);
	}

	.needle {
		position: absolute;
		top: 0.06em;
		bottom: 0.06em;
		width: 2px;
		background: #b3261e;
		box-shadow: 0 0 3px rgb(179 38 30 / 0.55);
		transform: translateX(-50%);
		transition: left 1s linear;
	}

	@media (prefers-reduced-motion: reduce) {
		.needle {
			transition: none;
		}
	}

	/* Paused, idle or a stream: the row stays, as an empty slot on the board. */
	.showtime.inactive > * {
		visibility: hidden;
	}

	.odometer {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		text-align: right;
		gap: 0.2rem;
		padding-left: clamp(1rem, 3vw, 2rem);
		border-left: 1px dashed rgb(255 255 255 / 0.2);
	}

	.odometer-value {
		font-family: var(--font-oswald);
		font-size: var(--fs-l);
		font-weight: 600;
		line-height: 1;
		color: var(--color-secondary-lighter);
		font-variant-numeric: tabular-nums;
	}

	.odometer-label {
		font-family: var(--font-oswald);
		font-size: 0.85rem;
		text-transform: uppercase;
		letter-spacing: 0.15em;
		color: var(--color-white-darker);
	}

	.odometer a {
		font-family: var(--font-special-elite);
		font-size: 0.8rem;
		color: var(--color-white-darkest);
	}

	.odometer a:hover {
		color: var(--color-white-lightest);
	}

	/* ---------- Label-maker tape (headings, range switcher) ---------- */
	.block-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem 1rem;
		margin-bottom: 1.25rem;
	}

	.tape {
		display: inline-block;
		margin: 0;
		padding: 0.3rem 0.9rem 0.35rem;
		background: #191817;
		color: #f3f1ec;
		font-family: var(--font-oswald);
		font-size: clamp(1.05rem, 0.9rem + 0.6vw, 1.4rem);
		font-weight: 500;
		text-transform: uppercase;
		letter-spacing: 0.22em;
		border-radius: 3px;
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.12),
			0 2px 5px rgb(0 0 0 / 0.35);
		text-shadow:
			0 -1px 0 rgb(0 0 0 / 0.7),
			0 1px 0 rgb(255 255 255 / 0.18);
		transform: rotate(-1deg);
	}

	.ranges {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.tape.small {
		font-size: 0.8rem;
		letter-spacing: 0.16em;
		padding: 0.25rem 0.65rem;
		text-decoration: none;
		transform: rotate(0.6deg);
		transition:
			transform 0.15s ease,
			background 0.15s ease;
	}

	.tape.small:nth-child(even) {
		transform: rotate(-0.8deg);
	}

	.tape.small:hover {
		transform: rotate(0deg) translateY(-1px);
	}

	.tape.small.active {
		background: var(--color-primary-darker);
	}

	.tape.small:focus-visible {
		outline: 2px solid var(--color-secondary);
		outline-offset: 2px;
	}

	.note,
	.fineprint {
		font-family: var(--font-special-elite);
		color: var(--ink);
	}

	.note {
		margin: 1rem 0 0;
		padding: 0.8rem 1rem;
		background: #fef3c7;
		box-shadow: 0 4px 10px -4px rgb(0 0 0 / 0.3);
		max-width: 40rem;
		transform: rotate(-0.4deg);
	}

	.fineprint {
		margin: -1.5rem 0 0;
		font-size: 0.8rem;
		text-align: right;
		color: var(--color-tertiary-darker);
	}

	/* ---------- Ticket stubs ---------- */
	.tickets {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 10.5rem), 1fr));
		gap: 1rem;
		filter: drop-shadow(0 3px 5px rgb(0 0 0 / 0.25));
	}

	.ticket {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 0.9rem 1.5rem 0.8rem;
		background: var(--paper);
		/* Notched sides like a torn ticket stub. */
		mask:
			radial-gradient(circle at 0 50%, transparent 0.55rem, #000 0.58rem) left / 51% 100% no-repeat,
			radial-gradient(circle at 100% 50%, transparent 0.55rem, #000 0.58rem) right / 51% 100%
				no-repeat;
	}

	.ticket::before {
		content: '';
		position: absolute;
		inset: 0.4rem 0.9rem;
		border: 1px dashed color-mix(in oklch, var(--color-primary-darker) 45%, transparent);
		pointer-events: none;
	}

	.ticket-label {
		font-family: var(--font-oswald);
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.25em;
		color: var(--color-primary-darker);
	}

	.ticket-value {
		font-family: var(--font-oswald);
		font-size: var(--fs-l);
		font-weight: 600;
		line-height: 1.05;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	.ticket-note {
		font-family: var(--font-special-elite);
		font-size: 0.75rem;
		color: var(--ink-soft);
	}

	/* ---------- Paper cards ---------- */
	.paper {
		position: relative;
		background: var(--paper);
		border: 1px solid var(--paper-edge);
		padding: 1.4rem 1.25rem 1.25rem;
		box-shadow: 0 0.75rem 1.5rem -1rem rgb(0 0 0 / 0.45);
		min-width: 0;
	}

	.paper h3 {
		margin: 0 0 1rem;
		font-family: var(--font-permanent-marker);
		font-size: 1.25rem;
		font-weight: normal;
		color: var(--ink);
		letter-spacing: 0.03em;
	}

	/* Faint graph paper. */
	.paper.graph {
		background:
			linear-gradient(rgb(70 110 170 / 0.07) 1px, transparent 1px) 0 0 / 100% 1.25rem,
			linear-gradient(90deg, rgb(70 110 170 / 0.07) 1px, transparent 1px) 0 0 / 1.25rem 100%,
			var(--paper);
	}

	.taped {
		transform: rotate(-0.6deg);
	}

	.taped.tilt-right {
		transform: rotate(0.7deg);
	}

	/* Strip of masking tape holding the card down. */
	.taped::before {
		content: '';
		position: absolute;
		top: -0.75rem;
		left: 50%;
		width: 6.5rem;
		height: 1.5rem;
		transform: translateX(-50%) rotate(-3deg);
		background: rgb(235 226 196 / 0.82);
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.15);
	}

	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
		gap: 2rem 1.5rem;
		margin-top: 2rem;
	}

	/* ---------- Polaroid wall ---------- */
	.wall {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(45%, 11rem), 1fr));
		gap: 1.75rem 1.25rem;
	}

	.wall li {
		min-width: 0;
		transform: rotate(var(--tilt));
		transition: transform 0.2s ease;
	}

	.wall li:hover,
	.wall li:focus-within {
		transform: rotate(0deg) translateY(-4px) scale(1.03);
		z-index: 1;
	}

	.polaroid {
		position: relative;
		display: block;
		padding: 0.7rem 0.7rem 0.9rem;
		background: var(--paper);
		border: 2px solid var(--paper-edge);
		box-shadow: 0.35rem 0.8rem 1.5rem -0.8rem rgb(0 0 0 / 0.5);
		text-decoration: none;
		text-align: center;
	}

	.polaroid img,
	.polaroid-blank {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		object-fit: cover;
		background: #dcd8cf;
	}

	.polaroid-blank {
		display: grid;
		place-items: center;
		font-size: 2.5rem;
		color: var(--ink-soft);
	}

	.caption {
		display: block;
		margin-top: 0.6rem;
		font-family: var(--font-permanent-marker);
		font-size: 1rem;
		line-height: 1.2;
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.caption-sub {
		display: block;
		margin-top: 0.15rem;
		font-family: var(--font-special-elite);
		font-size: 0.75rem;
		color: var(--ink-soft);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.sticker {
		position: absolute;
		top: -0.6rem;
		left: -0.6rem;
		z-index: 1;
		width: 2rem;
		height: 2rem;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--color-primary);
		color: var(--color-white-lightest);
		font-family: var(--font-permanent-marker);
		font-size: 0.95rem;
		box-shadow: 0 2px 4px rgb(0 0 0 / 0.35);
		transform: rotate(-8deg);
	}

	/* ---------- Lined paper lists ---------- */
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: 2rem 1.5rem;
		align-items: start;
	}

	.paper.lined {
		--row: 3.25rem;
		padding-left: 2.6rem;
		background:
			linear-gradient(
				90deg,
				transparent 2rem,
				rgb(200 60 60 / 0.35) 2rem 2.1rem,
				transparent 2.1rem
			),
			var(--paper);
	}

	.paper.lined:nth-child(odd) {
		transform: rotate(-0.5deg);
	}

	.paper.lined:nth-child(even) {
		transform: rotate(0.5deg);
	}

	/* Cassette J-card stripes across the top. */
	.paper.cassette {
		padding-top: 2.1rem;
	}

	.paper.cassette::before {
		content: '';
		position: absolute;
		top: 0.6rem;
		left: 0;
		right: 0;
		height: 0.8rem;
		background: linear-gradient(
			var(--color-primary) 0 30%,
			transparent 30% 45%,
			var(--color-secondary) 45% 70%,
			transparent 70% 82%,
			var(--color-tertiary-darker) 82%
		);
	}

	.hand {
		margin: 0 0 0.35rem;
		font-family: var(--font-permanent-marker);
		font-size: var(--fs-s);
		font-weight: normal;
		color: var(--color-primary-darker);
		line-height: 1.2;
	}

	.ranked {
		list-style: none;
		margin: 0;
		padding: 0;
		background: repeating-linear-gradient(
			transparent 0 calc(var(--row) - 1px),
			rgb(70 110 170 / 0.22) calc(var(--row) - 1px) var(--row)
		);
	}

	.ranked li {
		height: var(--row);
		display: grid;
		grid-template-columns: 1.6rem 2.2rem minmax(0, 1fr) auto;
		gap: 0.6rem;
		align-items: center;
	}

	.rank {
		margin-left: -2.3rem;
		width: 1.9rem;
		text-align: right;
		font-family: var(--font-permanent-marker);
		color: var(--color-primary-darker);
	}

	.pin {
		width: 2.2rem;
		height: 2.2rem;
		border-radius: 50%;
		object-fit: cover;
		display: block;
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.35);
	}

	.pin.square {
		border-radius: 2px;
	}

	.pin.blank {
		display: grid;
		place-items: center;
		background: #dcd8cf;
		color: var(--ink-soft);
	}

	.ranked-body {
		min-width: 0;
	}

	.ranked-body a,
	.receipt-body a {
		display: block;
		font-family: var(--font-oswald);
		font-weight: 600;
		font-size: 1.02rem;
		line-height: 1.2;
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.ranked-body a:hover,
	.receipt-body a:hover {
		color: var(--color-primary-darker);
		text-decoration: underline;
	}

	.by {
		display: block;
		font-family: var(--font-special-elite);
		font-size: 0.78rem;
		color: var(--ink-soft);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* A highlighter stroke for relative play counts. */
	.marker {
		display: block;
		height: 0.3rem;
		margin-top: 0.2rem;
	}

	.marker span {
		display: block;
		height: 100%;
		min-width: 0.4rem;
		background: color-mix(in oklch, var(--color-primary) 75%, transparent);
		border-radius: 999px 3px 999px 3px;
	}

	.count {
		font-family: var(--font-oswald);
		font-size: 1rem;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	/* ---------- Receipt ---------- */
	.receipt-wrap {
		filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.3));
		max-width: 62rem;
		margin: 0 auto;
	}

	.receipt {
		padding: 1.75rem clamp(1rem, 3vw, 2.25rem) 2.5rem;
		background: #fdfcf6;
		font-family: var(--font-special-elite);
		/* Torn zig-zag bottom edge. */
		mask:
			linear-gradient(#000 0 0) top / 100% calc(100% - 0.7rem) no-repeat,
			conic-gradient(from -45deg at bottom, transparent, #000 1deg 89deg, transparent 90deg)
				bottom / 1.4rem 0.7rem repeat-x;
	}

	.receipt-title {
		margin: 0;
		text-align: center;
		font-family: var(--font-special-elite);
		font-size: var(--fs-s);
		font-weight: normal;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	.receipt-sub,
	.receipt-foot,
	.receipt-empty {
		margin: 0.25rem 0 0;
		text-align: center;
		font-size: 0.8rem;
		color: var(--ink-soft);
	}

	.receipt-foot {
		margin-top: 1.25rem;
		text-transform: uppercase;
		letter-spacing: 0.2em;
	}

	.receipt-list {
		list-style: none;
		margin: 1rem 0 0;
		padding: 0.5rem 0 0;
		border-top: 2px dashed rgb(47 43 37 / 0.35);
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr));
		column-gap: 2.5rem;
	}

	.receipt-list li {
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr) auto;
		gap: 0.7rem;
		align-items: center;
		padding: 0.5rem 0;
		border-bottom: 1px dashed rgb(47 43 37 / 0.25);
	}

	.receipt-list img,
	.receipt-blank {
		width: 2.25rem;
		height: 2.25rem;
		object-fit: cover;
		display: grid;
		place-items: center;
		background: #dcd8cf;
		filter: saturate(0.85);
	}

	.receipt-body {
		min-width: 0;
	}

	.receipt-list time {
		font-size: 0.78rem;
		color: var(--ink-soft);
		white-space: nowrap;
	}

	/* ---------- Motion ---------- */
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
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

	/* ---------- Small screens ---------- */
	@media (max-width: 52rem) {
		.hero-inner {
			grid-template-columns: 1fr;
			justify-items: center;
			text-align: center;
		}

		.status,
		.tiles {
			justify-content: center;
		}

		.letterboard {
			width: 100%;
		}

		.odometer {
			align-items: center;
			text-align: center;
			padding: 1rem 0 0;
			border-left: 0;
			border-top: 1px dashed rgb(255 255 255 / 0.2);
			width: 100%;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.spinning .disc,
		.dot.playing,
		.tile {
			animation: none;
		}

		.wall li,
		.tape.small {
			transition: none;
		}
	}
</style>
