<script lang="ts">
	function scrollToTop() {
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
	}
</script>

<button type="button" class="scroll-to-top" aria-label="Scroll to top" onclick={scrollToTop}>
	<svg
		class="scroll-to-top__arrow"
		viewBox="0 0 24 24"
		fill="none"
		aria-hidden="true"
		focusable="false"
	>
		<path d="M5 15.5 12 8.5l7 7" />
	</svg>
</button>

<style lang="postcss">
	.scroll-to-top {
		--scroll-to-top-inset: calc(var(--chrome-corner-gap) + env(safe-area-inset-right, 0px));

		position: fixed;
		right: var(--scroll-to-top-inset);
		bottom: calc(var(--chrome-corner-gap) + env(safe-area-inset-bottom, 0px));
		z-index: 9990;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 3rem;
		height: 3rem;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: 0;
		background: var(--color-primary);
		color: var(--color-white-lightest);
		box-shadow: var(--box-shadow-elev-1);
		cursor: pointer;
		transition: background 150ms ease;
	}

	/* Fade in over 240px to 560px of scrolling, then rise ahead of the footer's version bar (its
	   timeline is set in Footer.svelte). Elsewhere the button is always there. */
	@supports (animation-timeline: scroll()) and (timeline-scope: --x) {
		.scroll-to-top {
			visibility: hidden;
			opacity: 0;
			animation:
				scroll-to-top-reveal linear both,
				scroll-to-top-lift linear both;
			animation-timeline: scroll(root), --footer-version-bar;
			animation-range:
				240px 560px,
				entry 0% entry 100%;
		}
	}

	@keyframes scroll-to-top-reveal {
		from {
			visibility: hidden;
			opacity: 0;
		}
		to {
			visibility: visible;
			opacity: 1;
		}
	}

	@keyframes scroll-to-top-lift {
		to {
			bottom: var(--chrome-above-footer);
		}
	}

	.scroll-to-top:hover {
		background: var(--color-primary-darker);
	}

	.scroll-to-top:focus-visible {
		outline: 2px solid var(--color-secondary);
		outline-offset: 2px;
	}

	.scroll-to-top__arrow {
		display: block;
		width: 1.35rem;
		height: 1.35rem;
		stroke: currentColor;
		stroke-width: 3.25;
		stroke-linecap: square;
		stroke-linejoin: miter;
	}
</style>
