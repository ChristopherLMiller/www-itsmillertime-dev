<script lang="ts">
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { PUBLIC_PAYLOAD_URL } from '$app/env/public';
	import Image from '#lib/components/Image/index.ts';
	import Icon from '#lib/components/Icon/index.ts';
	import ModelTimer, { type ModelTimerChange } from '#lib/components/ModelTimer/index.ts';
	import Panel from '#lib/components/Panel/index.ts';
	import StickyNote from '#lib/components/StickyNote/index.ts';
	import TimelineCard from '#lib/components/TimelineCard/index.ts';
	import { type Kit, type Media } from '#lib/types/payload-types.ts';
	import { convertDate } from '#lib/utils/convertDate/index.ts';
	import { formatBuildTime } from '#lib/utils/formatBuildTime/index.ts';
	import { toRelatedLinks } from '#lib/utils/relatedResources.ts';
	import Disqus from '#lib/components/Disqus/index.ts';
	import ShareButtons from '#lib/components/ShareButtons/index.ts';
	import VideoPlayer from '#lib/components/VideoPlayer/index.ts';
	import { modelQueryOptions, queryKeys } from '#lib/query/queries.ts';
	import { queryPersistRestored, seedServerQueryData } from '#lib/query/seedServerQuery.ts';
	import { pageMetaOverride } from '#lib/stores/pageMeta.ts';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
	const queryClient = useQueryClient();
	const includeNotStarted = $derived(
		data.includeNotStarted ||
			(!!page.data.session?.user &&
				(page.data.session?.user?.role as string[] | undefined)?.includes('admin'))
	);
	const query = createQuery(() =>
		modelQueryOptions(
			data.slug,
			includeNotStarted,
			includeNotStarted === data.includeNotStarted ? data.initialModel : null
		)
	);

	$effect(() => {
		if (!browser) return;
		void $queryPersistRestored;
		if (includeNotStarted !== data.includeNotStarted) return;
		seedServerQueryData(
			queryClient,
			queryKeys.model(data.slug, includeNotStarted),
			data.initialModel
		);
	});

	const modelData = $derived(
		query.isPlaceholderData ? data.initialModel : (query.data ?? data.initialModel)
	);
	const model = $derived(modelData?.model);

	// Derived values
	const kit = $derived(
		model && typeof model.model_meta.kit === 'object' && model.model_meta.kit != null
			? (model.model_meta.kit as Kit)
			: null
	);

	const modelGalleryImages = $derived(
		(model?.image ?? []).filter((img): img is Media => typeof img === 'object' && img !== null)
	);

	/** Fresh total/status from the timer, shown until the cached model catches up. */
	let timerOverride = $state<{ modelId: number; change: ModelTimerChange } | null>(null);
	const liveTimer = $derived(
		timerOverride && model && timerOverride.modelId === model.id ? timerOverride.change : null
	);

	const status = $derived(liveTimer?.status ?? model?.model_meta.status ?? 'NOT_STARTED');
	const statusDisplay = $derived(status.replace('_', ' ').toLowerCase());
	const statusClass = $derived(status.toLowerCase());
	const completionDate = $derived(
		model?.model_meta.completionDate ? convertDate(model.model_meta.completionDate) : null
	);
	const buildTime = $derived(
		formatBuildTime(liveTimer ? liveTimer.totalSeconds : model?.timeTracking?.totalSeconds)
	);
	const isAdmin = $derived(
		!!page.data.session?.user &&
			(page.data.session?.user?.role as string[] | undefined)?.includes('admin')
	);
	const cmsEditHref = $derived(
		isAdmin && model?.id != null
			? `${PUBLIC_PAYLOAD_URL}/admin/collections/models/${model.id}`
			: null
	);
	const relatedPosts = $derived(toRelatedLinks(model?.relatedPosts));
	const relatedModels = $derived(toRelatedLinks(model?.relatedResources?.relatedModels));
	const hasRelatedResources = $derived(relatedPosts.length > 0 || relatedModels.length > 0);

	function handleTimerChange(change: ModelTimerChange) {
		if (!model) return;
		timerOverride = { modelId: model.id, change };
		void queryClient.invalidateQueries({ queryKey: ['model', data.slug] });
		void queryClient.invalidateQueries({ queryKey: ['models'] });
	}

	$effect(() => {
		pageMetaOverride.set(modelData?.meta ?? null);
		return () => pageMetaOverride.set(null);
	});
</script>

{#if model}
	<article style:view-transition-name={`model-${model.slug}`}>
		<Panel hasBorder hasTexture={false}>
			<!-- Hero Section -->
			<div class="hero">
				<div class="hero-image-container">
					<Image image={model.model_meta.featuredImage as Media} />
					<div class="hero-fade"></div>
				</div>
				<div class="hero-content">
					<h1>{model.title}</h1>
					<div class="hero-meta">
						<div class="meta-left">
							<span class="status-badge {statusClass}">{statusDisplay}</span>
							{#if completionDate}
								<span class="meta-item">
									<Icon name="calendar" size={18} />
									<span>{completionDate}</span>
								</span>
							{/if}
							{#if buildTime}
								<span class="meta-item">
									<Icon name="clock" size={18} />
									<span>{buildTime}</span>
								</span>
							{/if}
							{#if status !== 'COMPLETED'}
								<ModelTimer modelId={model.id} onChange={handleTimerChange} />
							{/if}
							{#if cmsEditHref}
								<a
									href={cmsEditHref}
									target="_blank"
									rel="noopener noreferrer"
									class="cms-edit-link"
									aria-label="Edit this model in the CMS (opens in a new tab)"
								>
									Edit in CMS
								</a>
							{/if}
						</div>
						<div class="hero-share-wrapper">
							<ShareButtons url={page.url.href} title={model.title} className="hero-share" />
						</div>
					</div>
				</div>
			</div>

			<!-- Two-Column Content -->
			<div class="content-grid">
				<!-- Left Column: Build Log Timeline -->
				<div class="main-column">
					{#if model.buildLog && model.buildLog.length > 0}
						<section class="build-log-wrapper">
							<div class="build-log">
								<h2 class="build-log-title">Build Log</h2>
								<hr class="build-log-divider" />
								{#each model.buildLog as entry, i}
									<TimelineCard
										title={entry.title}
										content={entry.content}
										isLast={i === model.buildLog.length - 1}
									/>
								{/each}
							</div>
						</section>
					{/if}
				</div>

				<!-- Right Column: Sidebar -->
				<aside class="sidebar-column">
					<!-- Kit Info -->
					<div class="kit-note">
						<StickyNote title="About the Kit">
							<div>
								<strong>Manufacturer:</strong>
								{kit && typeof kit.manufacturer === 'object' && kit.manufacturer !== null
									? kit.manufacturer.title
									: ''}
							</div>
							<div>
								<strong>Scale:</strong>
								{kit && typeof kit.scale === 'object' && kit.scale !== null ? kit.scale.title : ''}
							</div>
							<div><strong>Year Released:</strong> {kit?.year_released}</div>
							<div><strong>Kit Number:</strong> {kit?.kit_number}</div>
							{#if kit?.scalemates}
								<div>
									<a
										class="scalemates-link"
										href={kit.scalemates}
										target="_blank"
										rel="noopener noreferrer"
									>
										Scalemates Link
										<Icon name="external-link" size={12} />
									</a>
								</div>
							{/if}
							{#if model.model_meta?.tags && model.model_meta?.tags.length > 0}
								<div>
									<strong>Tags:</strong>
									{#each model.model_meta.tags as tag, i}
										{#if typeof tag === 'object' && tag !== null}
											{tag.title}{i < model.model_meta.tags.length - 1 ? ', ' : ''}
										{/if}
									{/each}
								</div>
							{/if}
						</StickyNote>
					</div>

					{#if hasRelatedResources}
						<section class="related-section" aria-labelledby="model-related-heading">
							<h2 id="model-related-heading" class="related-heading">Related</h2>
							<ul class="related-list">
								{#each relatedPosts as post (post.id)}
									<li>
										<a href={`/articles/${post.slug}`} class="related-link">
											<span class="related-link-title">{post.title}</span>
											<span class="related-link-meta">Article</span>
										</a>
									</li>
								{/each}
								{#each relatedModels as related (related.id)}
									<li>
										<a href={`/models/${related.slug}`} class="related-link">
											<span class="related-link-title">{related.title}</span>
											<span class="related-link-meta">Model</span>
										</a>
									</li>
								{/each}
							</ul>
						</section>
					{/if}

					<!-- Videos -->
					{#if model.model_meta?.videos && model.model_meta.videos.length > 0}
						<div class="videos-section">
							{#each model.model_meta.videos as video}
								{#if video.url}
									<VideoPlayer title={video.title} url={video.url} />
								{/if}
							{/each}
						</div>
					{/if}

					<!-- Photos -->
					{#if modelGalleryImages.length > 0}
						<div class="photo-grid">
							{#each modelGalleryImages as image, index}
								<Image {image} hasLightbox gallery={modelGalleryImages} galleryIndex={index} />
							{/each}
						</div>
					{/if}
				</aside>
			</div>

			<!-- Comments Section -->
			<section class="comments-section">
				<Disqus identifier={`model-${model.slug}`} title={model.title} url={page.url.href} />
			</section>
		</Panel>
	</article>
{/if}

<style lang="postcss">
	/* Hero Section */
	.hero {
		position: relative;
		width: 100%;
		overflow: hidden;
	}

	.hero-image-container {
		position: relative;
		width: 100%;
		z-index: 0;
	}

	.hero-image-container :global(.image-wrapper) {
		width: 100%;
	}

	.hero-image-container :global(img) {
		width: 100%;
		height: auto;
		display: block;
	}

	.hero-fade {
		position: absolute;
		inset: 0;
		background: linear-gradient(180deg, rgba(228, 228, 228, 0) 50%, rgba(228, 228, 228, 1) 90%);
		pointer-events: none;
	}

	.hero-content {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		z-index: 1;
		padding: 2rem;
	}

	.hero-content h1 {
		font-family: var(--font-special-elite);
		font-size: clamp(2rem, 5vw, 3.5rem);
		color: var(--color-primary-darker);
		margin: 0 0 1rem 0;
		text-shadow:
			2px 2px 4px rgba(255, 255, 255, 0.9),
			-1px -1px 2px rgba(255, 255, 255, 0.9);
		line-height: 1.1;
	}

	.hero-meta {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 1rem;
	}

	.meta-left {
		display: flex;
		gap: 1rem;
		align-items: center;
		flex-wrap: wrap;
	}

	.status-badge {
		background: var(--color-primary);
		color: var(--color-white);
		padding: 0.4rem 0.8rem;
		font-size: var(--fs-xs);
		font-family: var(--font-oswald);
		text-transform: capitalize;
		font-weight: 600;
		letter-spacing: 0.05em;
	}

	.status-badge.in_progress {
		background: var(--color-secondary);
	}

	.status-badge.not_started {
		background: var(--color-tertiary);
	}

	.meta-item {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-family: var(--font-oswald);
		font-size: var(--fs-xs);
		color: var(--color-primary-darker);
	}

	.cms-edit-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.35rem 0.75rem;
		border: 1px solid var(--color-primary-darker);
		border-radius: 4px;
		background: transparent;
		font-family: var(--font-oswald);
		font-size: var(--fs-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		text-decoration: none;
		color: var(--color-primary-darker);
		transition:
			background 0.15s ease,
			border-color 0.15s ease,
			color 0.15s ease;

		&:hover,
		&:focus-visible {
			background: var(--color-primary-darker);
			border-color: var(--color-primary-darker);
			color: var(--color-white-lightest, #fff);
		}
	}

	.hero-share-wrapper :global(.hero-share) {
		margin: 0;
	}

	/* Two-Column Layout */
	.content-grid {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: 2rem;
		padding: clamp(1rem, 1rem + 1vw, 2rem);
		padding-top: 0;
	}

	.main-column {
		display: flex;
		flex-direction: column;
		gap: 2rem;
		min-height: 100%;
	}

	.sidebar-column {
		display: flex;
		flex-direction: column;
		gap: 2rem;
		align-self: start;
	}

	.kit-note {
		display: flex;
		justify-content: center;
	}

	.scalemates-link {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}

	.scalemates-link :global(.icon) {
		flex-shrink: 0;
		opacity: 0.75;
	}

	.related-section {
		border: var(--border-width) solid var(--color-primary-darker);
		background: var(--linen-paper);
		padding: 1rem;
	}

	.related-heading {
		margin: 0 0 0.75rem;
		font-family: var(--font-oswald);
		font-size: var(--fs-base);
		color: var(--color-primary-darker);
		text-transform: uppercase;
		letter-spacing: 0.02em;
	}

	.related-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}

	.related-link {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		padding: 0.45rem 0;
		border-bottom: 1px dotted color-mix(in srgb, var(--color-primary-darker) 30%, transparent);
		text-decoration: none;
		color: inherit;

		&:first-child {
			padding-top: 0;
		}

		&:last-child {
			border-bottom: none;
			padding-bottom: 0;
		}

		&:hover .related-link-title {
			color: var(--color-secondary);
		}
	}

	.related-link-title {
		font-family: var(--font-oswald);
		font-size: var(--fs-base);
		line-height: 1.25;
		color: var(--color-primary-darker);
		transition: color 0.2s;
	}

	.related-link-meta {
		font-family: var(--font-oswald);
		font-size: var(--fs-xs);
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--color-tertiary);
	}

	.build-log-wrapper {
		flex: 1;
		background: linear-gradient(135deg, #c9b287 0%, #b39d6f 100%);
		border: var(--border-width) solid #7a6a4a;
		padding: clamp(1rem, 1rem + 1vw, 2rem);
		border-radius: 4px;
		box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.1);
	}

	.build-log {
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.build-log-title {
		font-family: var(--font-special-elite);
		font-size: var(--fs-m);
		color: #3d3424;
		margin: 0 0 1rem 0;
	}

	.build-log-divider {
		margin: 0 0 2rem 0;
		border: none;
		border-bottom: 3px solid #7a6a4a;
		opacity: 0.6;
	}

	/* Videos Section */
	.videos-section {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	/* Photo Grid */
	.photo-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.5rem;
		border: var(--border-width) solid var(--color-primary-darker);
		background: var(--linen-paper);
		padding: 0.5rem;
	}

	/* Comments Section */
	.comments-section {
		width: 100%;
		padding: clamp(1rem, 1rem + 1vw, 2rem);
		padding-top: 0;
	}

	.placeholder {
		color: var(--color-tertiary);
		font-style: italic;
		margin: 0;
	}

	/* Responsive Design */
	@media (max-width: 768px) {
		/* Stack title/meta under the image so long names don't cover the photo */
		.hero {
			display: flex;
			flex-direction: column;
		}

		.hero-fade {
			/* Soft bottom edge into the stacked title area; keep it short so the photo stays visible */
			background: linear-gradient(
				180deg,
				rgba(228, 228, 228, 0) 70%,
				rgba(228, 228, 228, 0.65) 88%,
				rgba(228, 228, 228, 1) 100%
			);
		}

		.hero-content {
			position: static;
			padding: 1rem 1.5rem 1.25rem;
		}

		.hero-content h1 {
			font-size: clamp(1.5rem, 4vw, 2rem);
			margin-bottom: 0.75rem;
			text-shadow: none;
		}

		.hero-meta {
			flex-direction: column;
			align-items: flex-start;
			gap: 0.75rem;
		}

		.hero-share-wrapper {
			width: 100%;
		}

		.hero-share-wrapper :global(.hero-share) {
			justify-content: flex-start;
		}

		.content-grid {
			grid-template-columns: 1fr;
		}

		/* Flatten columns so kit note can sit above the build log on mobile */
		.main-column,
		.sidebar-column {
			display: contents;
		}

		.kit-note {
			order: 1;
		}

		.build-log-wrapper {
			order: 2;
		}

		.related-section {
			order: 3;
		}

		.videos-section {
			order: 4;
		}

		.photo-grid {
			order: 5;
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 480px) {
		.hero-content {
			padding: 0.85rem 1rem 1rem;
		}

		.hero-content h1 {
			margin-bottom: 0.5rem;
		}

		.meta-left {
			gap: 0.5rem;
		}

		.status-badge {
			font-size: 0.7rem;
			padding: 0.3rem 0.6rem;
		}

		.meta-item {
			font-size: 0.7rem;
		}
	}
</style>
