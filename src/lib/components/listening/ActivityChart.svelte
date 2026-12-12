<script lang="ts">
	import { bucketLabel, formatCount } from '#lib/listening/format.ts';
	import type { ActivityBucket, StatsRange } from '#lib/listening/types.ts';

	type Props = { buckets: ActivityBucket[]; range: StatsRange };

	const { buckets, range }: Props = $props();

	const max = $derived(Math.max(1, ...buckets.map((b) => b.count)));
	/** Label every nth bucket so axis labels never collide (at most ~12). */
	const labelEvery = $derived(Math.max(1, Math.ceil(buckets.length / 12)));
	const total = $derived(buckets.reduce((sum, b) => sum + b.count, 0));
	const busiest = $derived(
		buckets.reduce<ActivityBucket | null>((top, b) => (!top || b.count > top.count ? b : top), null)
	);
	const summary = $derived(
		busiest && busiest.count > 0
			? `Listens over time: ${formatCount(total)} in total, the most on ${busiest.label} (${formatCount(busiest.count)}).`
			: 'Listens over time: none yet in this range.'
	);
</script>

<figure class="activity">
	<div class="plot" role="img" aria-label={summary}>
		<div class="gridline top" aria-hidden="true">
			<span>{formatCount(max)}</span>
		</div>
		<div class="gridline mid" aria-hidden="true">
			<span>{formatCount(Math.round(max / 2))}</span>
		</div>
		<div class="bars" aria-hidden="true">
			{#each buckets as bucket, i (bucket.fromTs)}
				<div class="column">
					{#if bucket.count > 0}
						<div class="bar" style:height={`${(bucket.count / max) * 100}%`}></div>
					{/if}
					<div class="tip" class:flip={i > buckets.length / 2}>
						<strong>{formatCount(bucket.count)}</strong>
						{bucket.count === 1 ? 'listen' : 'listens'}
						<span>{bucket.label}</span>
					</div>
				</div>
			{/each}
		</div>
	</div>
	<div class="axis" aria-hidden="true">
		{#each buckets as bucket, i (bucket.fromTs)}
			<span>{i % labelEvery === 0 ? bucketLabel(range, bucket.fromTs) : ''}</span>
		{/each}
	</div>

	<table class="sr-only">
		<caption>Listens over time</caption>
		<thead><tr><th scope="col">Period</th><th scope="col">Listens</th></tr></thead>
		<tbody>
			{#each buckets as bucket (bucket.fromTs)}
				<tr><th scope="row">{bucket.label}</th><td>{bucket.count}</td></tr>
			{/each}
		</tbody>
	</table>
</figure>

<style lang="postcss">
	.activity {
		margin: 0;
	}

	.plot {
		position: relative;
		height: 180px;
		padding-top: 0.5rem;
	}

	.gridline {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 1px dashed color-mix(in oklch, var(--color-tertiary) 30%, transparent);
		pointer-events: none;
	}

	.gridline.top {
		top: 0.5rem;
	}

	.gridline.mid {
		top: calc(0.5rem + (100% - 0.5rem) / 2);
	}

	.gridline span {
		position: absolute;
		right: 0;
		top: -1.1rem;
		font-family: var(--font-oswald);
		font-size: 0.7rem;
		color: var(--color-tertiary);
	}

	.bars {
		position: relative;
		height: 100%;
		display: flex;
		align-items: flex-end;
		gap: 2px;
		border-bottom: 2px solid var(--color-primary-darker);
	}

	.column {
		position: relative;
		flex: 1 1 0;
		height: 100%;
		display: flex;
		align-items: flex-end;
		justify-content: center;
	}

	.bar {
		width: 100%;
		max-width: 2.5rem;
		min-height: 2px;
		background: var(--color-primary);
		border-radius: 4px 4px 0 0;
		transition: background 0.15s ease;
	}

	.column:hover .bar {
		background: var(--color-primary-darker);
	}

	.column:hover {
		background: color-mix(in oklch, var(--color-tertiary) 10%, transparent);
	}

	.tip {
		position: absolute;
		bottom: calc(100% + 0.25rem);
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

	.column:hover .tip {
		display: block;
	}

	.axis {
		display: flex;
		gap: 2px;
		margin-top: 0.3rem;
	}

	.axis span {
		flex: 1 1 0;
		min-width: 0;
		text-align: center;
		font-family: var(--font-oswald);
		font-size: 0.7rem;
		color: var(--color-tertiary);
		white-space: nowrap;
		overflow: visible;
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

	@media (prefers-reduced-motion: reduce) {
		.bar {
			transition: none;
		}
	}
</style>
