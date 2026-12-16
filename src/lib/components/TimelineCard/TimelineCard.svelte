<script lang="ts">
	import Lexical from '#lib/components/Lexical/index.ts';
	import type { LexicalEditorState } from '#lib/lexical/types.ts';

	type TimelineCardProps = {
		title: string;
		/** Lexical JSON from Payload */
		content: LexicalEditorState | null | undefined;
		isLast?: boolean;
	};

	const { title, content, isLast = false }: TimelineCardProps = $props();
</script>

<div class="timeline-item">
	<div class="timeline-marker-container">
		<div class="timeline-marker"></div>
		{#if !isLast}
			<div class="timeline-line"></div>
		{/if}
	</div>
	<details class="timeline-card">
		<summary class="timeline-title">
			<span class="timeline-title-text">{title}</span>
			<span class="timeline-toggle" aria-hidden="true"></span>
		</summary>
		<hr class="timeline-divider" />
		<div class="timeline-content">
			<Lexical data={content} />
		</div>
	</details>
</div>

<style>
	.timeline-item {
		display: grid;
		grid-template-columns: 40px 1fr;
		gap: 1rem;
		position: relative;
		margin-bottom: 2rem;
	}

	.timeline-marker-container {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.timeline-marker {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: #6b5634;
		border: 3px solid #c9b287;
		box-shadow: 0 0 0 3px #7a6a4a;
		position: relative;
		z-index: 2;
		margin-top: 0.5rem;
		flex-shrink: 0;
	}

	.timeline-line {
		position: absolute;
		left: 50%;
		top: 30px;
		bottom: -32px;
		width: 2px;
		background: #9d8659;
		transform: translateX(-50%);
		z-index: 1;
	}

	.timeline-card {
		background: rgba(255, 255, 255, 0.8);
		border: var(--border-width) solid #7a6a4a;
		padding: clamp(1rem, 1rem + 1vw, 2rem);
		border-radius: 4px;
	}

	/* Slides open where the browser can animate to `auto`; opens at once elsewhere. */
	@supports (interpolate-size: allow-keywords) {
		@media (prefers-reduced-motion: no-preference) {
			.timeline-card {
				interpolate-size: allow-keywords;
			}

			.timeline-card::details-content {
				block-size: 0;
				overflow: clip;
				transition:
					block-size 300ms ease,
					content-visibility 300ms allow-discrete;
			}

			.timeline-card[open]::details-content {
				block-size: auto;
			}
		}
	}

	.timeline-title {
		list-style: none;
		width: 100%;
		background: none;
		border: none;
		font-family: var(--font-special-elite);
		font-size: var(--fs-base);
		color: #3d3424;
		margin: 0;
		padding: 0;
		text-align: left;
		cursor: pointer;
		display: flex;
		justify-content: space-between;
		align-items: center;
		transition: color 0.2s ease;
	}

	.timeline-title:hover {
		color: #6b5634;
	}

	.timeline-title-text {
		flex: 1;
	}

	.timeline-toggle {
		font-size: 1.5rem;
		line-height: 1;
		font-family: monospace;
		font-weight: bold;
	}

	.timeline-title::-webkit-details-marker {
		display: none;
	}

	.timeline-toggle::before {
		content: '+';
	}

	.timeline-card[open] .timeline-toggle::before {
		content: '−';
	}

	.timeline-divider {
		margin: 0.75rem 0;
		border: none;
		border-bottom: 2px solid #7a6a4a;
		opacity: 0.5;
	}

	.timeline-content {
		color: var(--color-tertiary-darker);
		padding-top: 0.5rem;
	}

	@media (max-width: 480px) {
		.timeline-item {
			grid-template-columns: 30px 1fr;
		}

		.timeline-marker {
			width: 15px;
			height: 15px;
		}

		.timeline-line {
			top: 25px;
		}
	}
</style>
