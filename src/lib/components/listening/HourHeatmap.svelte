<script lang="ts">
	import { formatCount, hourLabel, hourName, WEEKDAYS } from '#lib/listening/format.ts';

	type Props = {
		/** Listens by [weekday Mon=0…Sun=6][hour 0–23]. */
		grid: number[][];
	};

	const { grid }: Props = $props();

	/** Five steps of one hue, light to dark; step 0 is "no listens". */
	const STEPS = [0, 1, 2, 3, 4] as const;
	const HOURS = Array.from({ length: 24 }, (_, h) => h);

	const max = $derived(Math.max(0, ...grid.flat()));

	function step(count: number): number {
		if (count <= 0 || max <= 0) return 0;
		return Math.min(4, Math.max(1, Math.ceil((count / max) * 4)));
	}

	const busiest = $derived.by(() => {
		let best = { day: 0, hour: 0, count: 0 };
		grid.forEach((hours, day) =>
			hours.forEach((count, hour) => {
				if (count > best.count) best = { day, hour, count };
			})
		);
		return best;
	});

	const summary = $derived(
		busiest.count > 0
			? `Listens by day and hour. The busiest hour is ${WEEKDAYS[busiest.day]} at ${hourName(busiest.hour)}, with ${formatCount(busiest.count)} listens.`
			: 'Listens by day and hour: none yet in this range.'
	);
</script>

<figure class="heatmap">
	<div class="grid" role="img" aria-label={summary}>
		<span class="corner" aria-hidden="true"></span>
		{#each HOURS as hour (hour)}
			<span class="hour" aria-hidden="true">{hour % 3 === 0 ? hourLabel(hour) : ''}</span>
		{/each}
		{#each grid as hours, day (day)}
			<span class="day" aria-hidden="true">{WEEKDAYS[day].slice(0, 3)}</span>
			{#each hours as count, hour (hour)}
				<span class="cell step-{step(count)}" aria-hidden="true">
					<span class="tip" class:flip={hour > 16} class:below={day < 2}>
						<strong>{formatCount(count)}</strong>
						{count === 1 ? 'listen' : 'listens'}
						<span>{WEEKDAYS[day]}, {hourName(hour)}</span>
					</span>
				</span>
			{/each}
		{/each}
	</div>
	<figcaption class="legend" aria-hidden="true">
		Less
		{#each STEPS as s (s)}
			<span class="cell step-{s}"></span>
		{/each}
		More
	</figcaption>
</figure>

<style lang="postcss">
	.heatmap {
		margin: 0;
	}

	.grid {
		display: grid;
		grid-template-columns: 2.25rem repeat(24, minmax(0, 1fr));
		gap: 2px;
	}

	.hour,
	.day {
		font-family: var(--font-oswald);
		font-size: 0.7rem;
		color: var(--color-tertiary);
		white-space: nowrap;
	}

	.hour {
		overflow: visible;
	}

	.day {
		display: flex;
		align-items: center;
	}

	.cell {
		position: relative;
		aspect-ratio: 1;
		min-height: 0.6rem;
		border-radius: 3px;
	}

	/* One hue (the site red), light → dark; empty cells stay neutral. */
	.step-0 {
		background: color-mix(in oklch, var(--color-tertiary) 12%, var(--color-white-lightest));
	}

	.step-1 {
		background: color-mix(in oklch, var(--color-primary) 25%, var(--color-white-lightest));
	}

	.step-2 {
		background: color-mix(in oklch, var(--color-primary) 50%, var(--color-white-lightest));
	}

	.step-3 {
		background: color-mix(in oklch, var(--color-primary) 78%, var(--color-white-lightest));
	}

	.step-4 {
		background: var(--color-primary-darker);
	}

	.grid .cell:hover {
		outline: 2px solid var(--color-tertiary-darkest);
		outline-offset: 1px;
		z-index: 1;
	}

	.tip {
		position: absolute;
		bottom: calc(100% + 0.35rem);
		left: 50%;
		transform: translateX(-50%);
		z-index: 2;
		display: none;
		white-space: nowrap;
		padding: 0.3rem 0.5rem;
		border-radius: 4px;
		background: var(--color-tertiary-darkest);
		color: var(--color-white-lightest);
		font-family: var(--font-oswald);
		font-size: 0.8rem;
		line-height: 1.3;
		pointer-events: none;
	}

	.tip span {
		display: block;
		font-size: 0.7rem;
		opacity: 0.8;
	}

	.tip.flip {
		left: auto;
		right: 0;
		transform: none;
	}

	.tip.below {
		bottom: auto;
		top: calc(100% + 0.35rem);
	}

	.cell:hover .tip {
		display: block;
	}

	.legend {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 3px;
		margin-top: 0.6rem;
		font-family: var(--font-oswald);
		font-size: 0.7rem;
		color: var(--color-tertiary);
	}

	.legend .cell {
		width: 0.8rem;
		min-height: 0.8rem;
	}
</style>
