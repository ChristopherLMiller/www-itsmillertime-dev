<script lang="ts">
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { get } from 'svelte/store';
	import { isSilentRefresh } from '#lib/stores/silentRefresh.ts';

	let phase = $state<'idle' | 'loading' | 'done'>('idle');
	/** Remounts the bar for each navigation so it starts from zero. */
	let navigation = $state(0);

	beforeNavigate(({ shallow, type }) => {
		if (shallow && type === 'goto') return;

		// Don't show the loading bar for silent background refreshes.
		if (get(isSilentRefresh)) return;

		navigation += 1;
		phase = 'loading';
	});

	afterNavigate(({ shallow, type }) => {
		if (shallow && type === 'goto') return;
		if (phase === 'loading') phase = 'done';
	});
</script>

{#if phase !== 'idle'}
	{#key navigation}
		<div
			class="navigation-progress"
			class:done={phase === 'done'}
			ontransitionend={(event) => {
				if (phase === 'done' && event.propertyName === 'opacity') phase = 'idle';
			}}
		></div>
	{/key}
{/if}

<style lang="postcss">
	.navigation-progress {
		position: fixed;
		top: 0;
		left: 0;
		width: 100%;
		height: 3px;
		background: linear-gradient(
			90deg,
			var(--color-primary) 0%,
			var(--color-secondary) 50%,
			var(--color-primary) 100%
		);
		z-index: 10030;
		box-shadow: 0 0 10px rgba(0, 0, 0, 0.3);
		background-size: 200% 100%;
		animation: shimmer 2s ease-in-out infinite;
		pointer-events: none;
		/* Quick at first, then slower and slower: the real progress isn't known. */
		transform: scaleX(0.9);
		transform-origin: left;
		transition: transform 8s cubic-bezier(0.1, 0.7, 0.2, 1);

		@starting-style {
			transform: scaleX(0);
		}
	}

	.navigation-progress.done {
		transform: scaleX(1);
		opacity: 0;
		transition:
			transform 150ms ease-out,
			opacity 150ms ease 150ms;
	}

	@keyframes shimmer {
		0% {
			background-position: -200% 0;
		}
		100% {
			background-position: 200% 0;
		}
	}
</style>
