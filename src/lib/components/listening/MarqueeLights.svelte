<!--
	A ring of theater-marquee bulbs around its positioned parent. Bulbs are counted from
	the measured size so they sit evenly with one in each corner, and a three-phase chase
	runs clockwise around the ring.
-->
<script lang="ts">
	interface Props {
		/** Target distance between bulb centers, in px. */
		spacing?: number;
	}

	const { spacing = 24 }: Props = $props();

	/** One full chase cycle; each bulb is lit for a third of it. */
	const CYCLE_S = 1.2;

	let width = $state(0);
	let height = $state(0);

	/** Bulbs along the top and bottom, corners included. */
	const across = $derived(Math.max(2, Math.round(width / spacing) + 1));
	/** Bulbs down each side, corners excluded (the rows own them). */
	const down = $derived(Math.max(0, Math.round(height / spacing) - 1));

	/** Offset into the cycle for the bulb at `index` around the ring, so the light travels. */
	function delay(index: number): string {
		const phase = (3 - (index % 3)) % 3;
		return `${-(phase * CYCLE_S) / 3}s`;
	}

	/** Clockwise ring index: top left→right, right top→bottom, bottom right→left, left bottom→top. */
	const ring = $derived({
		top: (i: number) => i,
		right: (i: number) => across + i,
		bottom: (i: number) => across + down + (across - 1 - i),
		left: (i: number) => 2 * across + down + (down - 1 - i)
	});
</script>

<div
	class="lights"
	style:--cycle={`${CYCLE_S}s`}
	aria-hidden="true"
	bind:clientWidth={width}
	bind:clientHeight={height}
>
	{#if width && height}
		<div class="row top">
			{#each { length: across }, i (i)}
				<span class="bulb" style:animation-delay={delay(ring.top(i))}></span>
			{/each}
		</div>
		<div class="col right">
			<span class="slot"></span>
			{#each { length: down }, i (i)}
				<span class="bulb" style:animation-delay={delay(ring.right(i))}></span>
			{/each}
			<span class="slot"></span>
		</div>
		<div class="row bottom">
			{#each { length: across }, i (i)}
				<span class="bulb" style:animation-delay={delay(ring.bottom(i))}></span>
			{/each}
		</div>
		<div class="col left">
			<span class="slot"></span>
			{#each { length: down }, i (i)}
				<span class="bulb" style:animation-delay={delay(ring.left(i))}></span>
			{/each}
			<span class="slot"></span>
		</div>
	{/if}
</div>

<style>
	.lights {
		--bulb: 0.62rem;
		position: absolute;
		inset: 0.45rem;
		pointer-events: none;
		animation: power-on 0.6s ease-out both;
	}

	.row,
	.col {
		position: absolute;
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.row {
		left: 0;
		right: 0;
		height: var(--bulb);
	}

	.top {
		top: 0;
	}

	.bottom {
		bottom: 0;
	}

	.col {
		top: 0;
		bottom: 0;
		width: var(--bulb);
		flex-direction: column;
	}

	.left {
		left: 0;
	}

	.right {
		right: 0;
	}

	.slot,
	.bulb {
		flex: none;
		width: var(--bulb);
		height: var(--bulb);
	}

	.bulb {
		border-radius: 50%;
		background: radial-gradient(
			circle at 40% 35%,
			#fffdf2 0 12%,
			#ffe7a0 32%,
			#f0b443 68%,
			#a8701e
		);
		box-shadow:
			0 0 0 2px #15120f,
			0 0 6px 2px rgb(255 200 95 / 0.6),
			0 0 16px 5px rgb(255 170 60 / 0.22);
		animation: chase var(--cycle) steps(1, end) infinite;
	}

	@keyframes chase {
		0% {
			filter: none;
			box-shadow:
				0 0 0 2px #15120f,
				0 0 6px 2px rgb(255 200 95 / 0.6),
				0 0 16px 5px rgb(255 170 60 / 0.22);
		}
		33.333%,
		100% {
			filter: brightness(0.42) saturate(0.7);
			box-shadow: 0 0 0 2px #15120f;
		}
	}

	@keyframes power-on {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.lights,
		.bulb {
			animation: none;
		}
	}
</style>
