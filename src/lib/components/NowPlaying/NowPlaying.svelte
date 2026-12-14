<script lang="ts">
	import { PUBLIC_PAYLOAD_API_ENDPOINT } from '$app/env/public';
	import { page } from '$app/state';
	import { hasRecentLiveNowPlaying, liveNowPlaying } from '#lib/listening/liveNowPlaying.svelte.ts';
	import {
		MA_NOW_PLAYING_PATH,
		fromMaSnapshot,
		formatClock,
		isMaSnapshot,
		trackProgress
	} from '#lib/listening/musicAssistant.ts';
	import type { NowPlayingTrack } from '#lib/listening/types.ts';
	import { onMount, tick } from 'svelte';

	const nowPlayingUrl = `${PUBLIC_PAYLOAD_API_ENDPOINT.replace(/\/$/, '')}${MA_NOW_PLAYING_PATH}`;

	type NowPlayingWidgetProps = {
		refreshIntervalMs?: number;
		position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
		className?: string;
		showWhenIdle?: boolean;
		idleLabel?: string;
	};

	const {
		/** Fallback only: changes normally arrive live over /api/cms-events. */
		refreshIntervalMs = 60000,
		position = 'bottom-right',
		className = '',
		showWhenIdle = false,
		idleLabel = 'Last played'
	}: NowPlayingWidgetProps = $props();

	const DISMISS_KEY = 'now-playing-widget-dismissed';
	const MUSIC_PATH = '/music';
	/** Pointer travel (px) before a press becomes a drag; anything less is a click. */
	const DRAG_THRESHOLD = 4;

	let isPlaying = $state(false);
	let isPaused = $state(false);
	/** Ticks once a second while playing, for the elapsed time. */
	let nowMs = $state(Date.now());
	let track = $state<NowPlayingTrack | null>(null);
	let widgetEl = $state<HTMLDivElement | null>(null);
	let isDragging = $state(false);
	let wasDragged = $state(false);
	let dismissed = $state(false);
	/** Cover art URL that failed to load; the placeholder shows instead. */
	let failedImage = $state<string | null>(null);
	let dragOffset = { x: 0, y: 0 };
	let pressStart: { x: number; y: number; id: number } | null = null;

	let trackEl = $state<HTMLSpanElement | null>(null);
	let artistEl = $state<HTMLSpanElement | null>(null);
	let albumEl = $state<HTMLSpanElement | null>(null);
	let trackOverflows = $state(false);
	let artistOverflows = $state(false);
	let albumOverflows = $state(false);

	// The music page shows the same track, so the widget stays out of its way.
	const onMusicPage = $derived(page.url.pathname.startsWith(MUSIC_PATH));
	const hasTrack = $derived(Boolean(track) && (isPlaying || showWhenIdle) && !onMusicPage);
	const shouldShow = $derived(hasTrack && !dismissed);
	const statusText = $derived(isPlaying ? 'Now playing' : isPaused ? 'Paused' : idleLabel);
	const image = $derived(track?.image && track.image !== failedImage ? track.image : null);
	const progress = $derived(trackProgress(track, isPlaying, nowMs));

	$effect(() => {
		if (!isPlaying || !shouldShow) return;
		nowMs = Date.now();
		const id = setInterval(() => (nowMs = Date.now()), 1000);
		return () => clearInterval(id);
	});

	function checkOverflow(el: HTMLSpanElement | null): boolean {
		if (!el) return false;
		return el.scrollWidth > el.clientWidth;
	}

	$effect(() => {
		// Re-run when track changes
		void track;
		tick().then(() => {
			trackOverflows = checkOverflow(trackEl);
			artistOverflows = checkOverflow(artistEl);
			albumOverflows = checkOverflow(albumEl);
		});
	});

	function dismiss(e: MouseEvent) {
		e.stopPropagation();
		e.preventDefault();
		setDismissed(true);
	}

	function setDismissed(value: boolean) {
		dismissed = value;
		try {
			if (value) localStorage.setItem(DISMISS_KEY, '1');
			else localStorage.removeItem(DISMISS_KEY);
		} catch {
			void 0;
		}
	}

	function getInitialPosition(): { top?: string; bottom?: string; left?: string; right?: string } {
		switch (position) {
			case 'bottom-right':
				return { bottom: '1rem', right: '1rem' };
			case 'bottom-left':
				return { bottom: '1rem', left: '1rem' };
			case 'top-right':
				return { top: '1rem', right: '1rem' };
			case 'top-left':
				return { top: '1rem', left: '1rem' };
		}
	}

	function onPointerDown(e: PointerEvent) {
		if (!widgetEl || e.button !== 0) return;
		const rect = widgetEl.getBoundingClientRect();
		dragOffset.x = e.clientX - rect.left;
		dragOffset.y = e.clientY - rect.top;
		pressStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
		wasDragged = false;
	}

	function onPointerMove(e: PointerEvent) {
		if (!widgetEl || !pressStart || e.pointerId !== pressStart.id) return;

		// Capture only once the press is a drag, so a plain click still reaches the link.
		if (!isDragging) {
			const moved = Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y);
			if (moved < DRAG_THRESHOLD) return;
			isDragging = true;
			wasDragged = true;
			widgetEl.setPointerCapture(e.pointerId);
		}

		const x = Math.max(
			0,
			Math.min(e.clientX - dragOffset.x, window.innerWidth - widgetEl.offsetWidth)
		);
		const y = Math.max(
			0,
			Math.min(e.clientY - dragOffset.y, window.innerHeight - widgetEl.offsetHeight)
		);

		widgetEl.style.left = `${x}px`;
		widgetEl.style.top = `${y}px`;
		widgetEl.style.right = 'auto';
		widgetEl.style.bottom = 'auto';
	}

	function onPointerUp(e: PointerEvent) {
		pressStart = null;
		if (!widgetEl || !isDragging) return;
		isDragging = false;
		if (widgetEl.hasPointerCapture(e.pointerId)) widgetEl.releasePointerCapture(e.pointerId);
	}

	/** After a drag, swallow the click the release produces instead of following the link. */
	function handleClick(e: MouseEvent) {
		if (wasDragged) {
			e.preventDefault();
			e.stopPropagation();
			wasDragged = false;
		}
	}

	// Live pushes from Music Assistant, relayed by the site server (see nowPlayingHub.server.ts).
	$effect(() => {
		const live = liveNowPlaying.value;
		if (!liveNowPlaying.receivedAt || !live) return;
		isPlaying = live.isPlaying;
		isPaused = live.state === 'paused';
		track = live.track;
	});

	async function fetchNowPlaying() {
		const startedAt = Date.now();
		try {
			const response = await fetch(nowPlayingUrl, {
				headers: {
					Accept: 'application/json'
				},
				cache: 'no-store'
			});

			if (!response.ok) {
				throw new Error('Failed to load now playing');
			}

			const body: unknown = await response.json();
			if (!isMaSnapshot(body)) throw new Error('Unexpected now playing response');
			const data = fromMaSnapshot(body);
			// A live push that landed meanwhile is newer than this answer.
			if (liveNowPlaying.receivedAt > startedAt) return;
			isPlaying = data.isPlaying;
			isPaused = data.state === 'paused';
			track = data.track;
		} catch {
			if (liveNowPlaying.receivedAt > startedAt || hasRecentLiveNowPlaying(refreshIntervalMs))
				return;
			isPlaying = false;
			isPaused = false;
			track = null;
		}
	}

	/** The card is re-created after being closed or hidden, so each new element gets the corner position. */
	let positionedEl: HTMLDivElement | null = null;

	$effect(() => {
		if (widgetEl && widgetEl !== positionedEl) {
			Object.assign(widgetEl.style, getInitialPosition());
			positionedEl = widgetEl;
		}
	});

	onMount(() => {
		try {
			dismissed = localStorage.getItem(DISMISS_KEY) === '1';
		} catch {
			void 0;
		}

		let intervalId: ReturnType<typeof setInterval> | null = null;
		let idleId: number | undefined;
		let idleTimeoutId: ReturnType<typeof setTimeout> | undefined;
		let cancelled = false;

		function startPolling() {
			if (cancelled) return;
			void fetchNowPlaying();
			intervalId = setInterval(() => {
				if (document.visibilityState === 'hidden') return;
				if (hasRecentLiveNowPlaying(refreshIntervalMs)) return;
				void fetchNowPlaying();
			}, refreshIntervalMs);
		}

		function onVisibilityChange() {
			if (
				document.visibilityState === 'visible' &&
				!cancelled &&
				!hasRecentLiveNowPlaying(20_000)
			) {
				void fetchNowPlaying();
			}
		}

		// Defer network + interval until after first paint so every page's critical path stays clear.
		const ric = (
			window as Window & {
				requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
			}
		).requestIdleCallback;
		if (typeof ric === 'function') {
			idleId = ric(startPolling, { timeout: 3000 });
		} else {
			idleTimeoutId = setTimeout(startPolling, 1500);
		}

		document.addEventListener('visibilitychange', onVisibilityChange);

		return () => {
			cancelled = true;
			const cancelIdle = (window as Window & { cancelIdleCallback?: (id: number) => void })
				.cancelIdleCallback;
			if (idleId !== undefined && typeof cancelIdle === 'function') cancelIdle(idleId);
			if (idleTimeoutId !== undefined) clearTimeout(idleTimeoutId);
			if (intervalId !== null) clearInterval(intervalId);
			document.removeEventListener('visibilitychange', onVisibilityChange);
		};
	});
</script>

{#if shouldShow}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="now-playing-widget {className}"
		class:dragging={isDragging}
		bind:this={widgetEl}
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerUp}
		onclickcapture={handleClick}
		aria-live="polite"
		role="status"
	>
		<button class="close-btn" onclick={dismiss} aria-label="Dismiss now playing widget">
			&times;
		</button>
		<a class="artwork" href={MUSIC_PATH} tabindex="-1" aria-hidden="true">
			{#if image}
				<img
					src={image}
					alt={`Album art for ${track?.name} by ${track?.artist}`}
					loading="lazy"
					draggable="false"
					onerror={() => (failedImage = image)}
				/>
			{:else}
				<div class="placeholder" aria-hidden="true">♪</div>
			{/if}
		</a>
		<a
			class="details"
			href={MUSIC_PATH}
			aria-label={`${statusText}: ${track?.name} by ${track?.artist}. Open music page`}
		>
			<span class="status">
				<span class="dot {isPlaying ? 'playing' : ''}" aria-hidden="true"></span>
				{statusText}
				{#if progress}
					<!-- On the status line, so it takes no extra room; ticks every second, so not announced. -->
					<span class="time" aria-hidden="true">
						{formatClock(progress.elapsed)} / {formatClock(progress.duration)}
					</span>
				{/if}
			</span>
			<span class="track" class:scrollable={trackOverflows} bind:this={trackEl}>
				<span class="marquee-inner">{track?.name}</span>
			</span>
			<span class="artist" class:scrollable={artistOverflows} bind:this={artistEl}>
				<span class="marquee-inner">{track?.artist}</span>
			</span>
			{#if track?.album}
				<span class="album" class:scrollable={albumOverflows} bind:this={albumEl}>
					<span class="marquee-inner">{track.album}</span>
				</span>
			{/if}
		</a>
	</div>
{:else if hasTrack}
	<button
		class="reopen-btn {position}"
		onclick={() => setDismissed(false)}
		aria-label={`Show ${statusText.toLowerCase()}: ${track?.name} by ${track?.artist}`}
		title={`${statusText}: ${track?.name} — ${track?.artist}`}
	>
		<span aria-hidden="true">♪</span>
		{#if isPlaying}
			<span class="dot playing" aria-hidden="true"></span>
		{/if}
	</button>
{/if}

<style lang="postcss">
	.now-playing-widget {
		position: fixed;
		display: grid;
		grid-template-columns: 56px 1fr;
		gap: 0.4rem;
		align-items: center;
		padding: 0.25rem;
		background: var(--color-white-lightest);
		border: 2px solid var(--color-primary-darker);
		border-radius: 8px;
		box-shadow: var(--box-shadow-elev-1);
		color: var(--color-primary-darkest);
		font-family: var(--font-oswald);
		width: 280px;
		z-index: 10000;
		cursor: grab;
		user-select: none;
		touch-action: none;
		transition: box-shadow 0.2s ease;
	}

	.now-playing-widget.dragging {
		cursor: grabbing;
		box-shadow: var(--box-shadow-elev-2);
		opacity: 0.92;
	}

	.now-playing-widget:not(.dragging):hover {
		box-shadow: var(--box-shadow-elev-2);
	}

	.close-btn {
		position: absolute;
		top: -0.5rem;
		right: -0.5rem;
		width: 1.25rem;
		height: 1.25rem;
		border-radius: 999px;
		border: 1px solid var(--color-primary-darker);
		background: var(--color-white-lightest);
		color: var(--color-tertiary);
		font-size: 0.85rem;
		line-height: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		padding: 0;
		opacity: 0;
		transition:
			opacity 0.15s ease,
			color 0.15s ease,
			background 0.15s ease;
		z-index: 1;
		touch-action: manipulation;
	}

	.now-playing-widget:hover .close-btn,
	.close-btn:focus-visible {
		opacity: 1;
	}

	.close-btn:hover {
		background: var(--color-primary-darker);
		color: var(--color-white-lightest);
	}

	.close-btn:focus-visible {
		outline: 2px solid var(--color-secondary);
		outline-offset: 1px;
	}

	.reopen-btn {
		position: fixed;
		z-index: 10000;
		width: 2.5rem;
		height: 2.5rem;
		padding: 0;
		border-radius: 999px;
		border: 2px solid var(--color-primary-darker);
		background: var(--color-white-lightest);
		color: var(--color-primary-darkest);
		box-shadow: var(--box-shadow-elev-1);
		font-size: 1.1rem;
		line-height: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		opacity: 0.85;
		transition:
			opacity 0.15s ease,
			box-shadow 0.2s ease;
	}

	.reopen-btn:hover,
	.reopen-btn:focus-visible {
		opacity: 1;
		box-shadow: var(--box-shadow-elev-2);
	}

	.reopen-btn:focus-visible {
		outline: 2px solid var(--color-secondary);
		outline-offset: 2px;
	}

	.reopen-btn.bottom-right {
		bottom: 1rem;
		right: 1rem;
	}

	.reopen-btn.bottom-left {
		bottom: 1rem;
		left: 1rem;
	}

	.reopen-btn.top-right {
		top: 1rem;
		right: 1rem;
	}

	.reopen-btn.top-left {
		top: 1rem;
		left: 1rem;
	}

	.reopen-btn .dot {
		position: absolute;
		top: 0.1rem;
		right: 0.1rem;
	}

	.artwork {
		width: 56px;
		height: 56px;
		border-radius: 6px;
		background: var(--color-white-darker);
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border: 1px solid var(--color-primary-darker);
		flex-shrink: 0;
	}

	.artwork img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
	}

	.placeholder {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--color-secondary-lighter);
		color: var(--color-primary-darkest);
		font-size: 0.75rem;
		letter-spacing: 0.1em;
	}

	.details {
		display: flex;
		flex-direction: column;
		gap: 0.05rem;
		min-width: 0;
		overflow: hidden;
		text-decoration: none;
		color: inherit;
		cursor: pointer;
		padding-right: 0.25rem;
	}

	.status {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.65rem;
		text-transform: uppercase;
		letter-spacing: 0.15em;
		color: var(--color-tertiary);
		line-height: 1.4;
	}

	.dot {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 999px;
		background: var(--color-secondary);
		flex-shrink: 0;
	}

	.dot.playing {
		animation: pulse 1.6s ease-in-out infinite;
	}

	.track,
	.artist,
	.album {
		display: block;
		overflow: hidden;
		white-space: nowrap;
		position: relative;
	}

	.track {
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-primary-darkest);
		line-height: 1.3;
	}

	.artist {
		font-size: 0.85rem;
		color: var(--color-tertiary);
		line-height: 1.3;
	}

	.album {
		font-size: 0.8rem;
		color: var(--color-tertiary);
		line-height: 1.3;
	}

	.marquee-inner {
		display: inline-block;
	}

	.time {
		margin-left: auto;
		/* Clear of the close button on the corner. */
		margin-right: 0.5rem;
		font-size: 0.8rem;
		/* Fits within the status line's own height, so the card doesn't grow when it appears. */
		line-height: 1;
		letter-spacing: 0.05em;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.scrollable .marquee-inner {
		padding-right: 2.5rem;
	}

	.now-playing-widget:not(.dragging):hover .scrollable .marquee-inner {
		animation: marquee 6s linear infinite;
	}

	@keyframes marquee {
		0% {
			transform: translateX(0);
		}
		15% {
			transform: translateX(0);
		}
		85% {
			transform: translateX(calc(-100% + 200px));
		}
		100% {
			transform: translateX(calc(-100% + 200px));
		}
	}

	@keyframes pulse {
		0% {
			box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.8);
		}
		70% {
			box-shadow: 0 0 0 6px rgba(255, 255, 255, 0);
		}
		100% {
			box-shadow: 0 0 0 0 rgba(255, 255, 255, 0);
		}
	}

	@media (max-width: 480px) {
		.now-playing-widget {
			width: 250px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.now-playing-widget,
		.reopen-btn {
			transition: none;
		}

		.dot.playing {
			animation: none;
		}

		.now-playing-widget:hover .scrollable .marquee-inner {
			animation: none;
		}
	}
</style>
