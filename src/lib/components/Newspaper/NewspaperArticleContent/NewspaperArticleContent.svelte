<script lang="ts">
	import { page } from '$app/state';
	import Image from '#lib/components/Image/index.ts';
	import Lexical from '#lib/components/Lexical/index.ts';
	import { PUBLIC_PAYLOAD_URL } from '$app/env/public';
	import type { ArticleRelatedModel } from '#lib/cache/articleCache.ts';
	import type { Media, Post, PostsTag } from '#lib/types/payload-types.ts';
	import { toRelatedLinks } from '#lib/utils/relatedResources.ts';
	import type { Snippet } from 'svelte';
	import NewspaperDraftBadge from '../NewspaperDraftBadge/NewspaperDraftBadge.svelte';

	interface Props {
		article: Post;
		relatedModels?: ArticleRelatedModel[];
		share?: Snippet;
		footer?: Snippet;
	}

	let { article, relatedModels = [], share, footer }: Props = $props();
	const isAdmin = $derived(
		!!page.data.session?.user &&
			(page.data.session?.user?.role as string[] | undefined)?.includes('admin')
	);

	const cmsEditHref = $derived(
		isAdmin && article.id != null
			? `${PUBLIC_PAYLOAD_URL}/admin/collections/posts/${article.id}`
			: null
	);

	const relatedPosts = $derived(toRelatedLinks(article.relatedPosts));
	const hasRelatedResources = $derived(relatedPosts.length > 0 || relatedModels.length > 0);

	function featuredMedia(post: Post): Media | null {
		const fi = post.featuredImage;
		if (fi && typeof fi === 'object') return fi as Media;
		return null;
	}

	const dateOpts: Intl.DateTimeFormatOptions = {
		year: 'numeric',
		month: 'long',
		day: 'numeric'
	};

	const pubRaw = $derived(article.originalPublicationDate ?? article.createdAt);

	const pubLabel = $derived(pubRaw ? new Date(pubRaw).toLocaleDateString('en-US', dateOpts) : '');

	const createdLabel = $derived(
		article.createdAt ? new Date(article.createdAt).toLocaleDateString('en-US', dateOpts) : ''
	);

	const categoryTitle = $derived(
		typeof article.category === 'object' && article.category?.title ? article.category.title : null
	);
	const featured = $derived(featuredMedia(article));

	let bodyEl: HTMLElement | undefined = $state();
	let endEl: HTMLElement | undefined = $state();

	/**
	 * Wrapped columns reserve a full row even when the last one holds a few lines. Pull what follows
	 * up to where the text really ends.
	 */
	$effect(() => {
		const body = bodyEl;
		const end = endEl;
		if (!body || !end || !CSS.supports('column-wrap', 'wrap')) return;
		const trim = () => {
			const unused = body.getBoundingClientRect().bottom - end.getBoundingClientRect().bottom;
			body.style.marginBlockEnd = `${-Math.max(0, unused)}px`;
		};
		const observer = new ResizeObserver(trim);
		observer.observe(body);
		// Text can reflow without changing the number of rows.
		for (const child of body.children) observer.observe(child);
		return () => observer.disconnect();
	});

	function tagLabel(tag: number | PostsTag): string {
		if (typeof tag === 'object' && tag?.title) return tag.title;
		return String(tag);
	}

	function tagKey(tag: number | PostsTag, i: number): string | number {
		if (typeof tag === 'object' && tag?.id != null) return tag.id;
		return `${tag}-${i}`;
	}
</script>

<div class="article-landing">
	{#if featured}
		<div class="article-featured">
			<Image
				image={featured}
				transitionName={`article-featured-image-${article.slug}`}
				hasBorder
				objectFit="cover"
				sizes="(min-width: 768px) min(70vw, 720px), 100vw"
			/>
		</div>
	{:else}
		<hr class="article-rule" />
	{/if}

	<article class="article-body post contents" bind:this={bodyEl}>
		<h1
			class="article-title"
			style:view-transition-name={article.slug ? `article-headline-${article.slug}` : undefined}
		>
			{article.title}
		</h1>
		{#if pubLabel || createdLabel || article._status === 'draft' || categoryTitle || cmsEditHref || share || article.tags?.length}
			<div
				class="article-dateline"
				style:view-transition-name={article.slug ? `article-dateline-${article.slug}` : undefined}
			>
				{#if pubLabel || createdLabel || article._status === 'draft'}
					<div
						class="article-meta article-meta--dates"
						style:view-transition-name={`article-meta-${article.slug}`}
					>
						{#if article._status === 'draft'}
							<NewspaperDraftBadge />
						{:else if pubLabel}
							<span style:view-transition-name={`article-pub-date-${article.slug}`}>
								Published on {pubLabel}
							</span>
						{/if}
						{#if createdLabel}
							<span>First written {createdLabel}</span>
						{/if}
					</div>
				{/if}
				{#if categoryTitle || cmsEditHref}
					<div class="article-meta article-meta--classification">
						{#if categoryTitle}
							<span style:view-transition-name={`article-category-${article.slug}`}>
								Filed under {categoryTitle}
							</span>
						{/if}
						{#if categoryTitle && cmsEditHref}
							<span class="article-meta-sep" aria-hidden="true">|</span>
						{/if}
						{#if cmsEditHref}
							<a
								href={cmsEditHref}
								target="_blank"
								rel="noopener noreferrer"
								class="article-cms-edit-link"
								aria-label="Edit this post in the CMS (opens in a new tab)"
							>
								Edit in CMS
							</a>
						{/if}
					</div>
				{/if}
				{#if article.tags?.length}
					<div
						class="article-tags"
						aria-label="Topics"
						style:view-transition-name={article.slug ? `article-tags-${article.slug}` : undefined}
					>
						{#each article.tags as tag, i (tagKey(tag, i))}
							<span class="article-tag">{tagLabel(tag)}</span>
						{/each}
					</div>
				{/if}
				{#if share}
					<div class="article-share">
						{@render share()}
					</div>
				{/if}
			</div>
		{/if}
		<div
			class="article-lexical"
			style:view-transition-name={article.slug ? `article-content-${article.slug}` : undefined}
		>
			<Lexical data={article.content as never} />
		</div>

		{#if hasRelatedResources}
			<aside class="article-related" aria-label="Related links">
				<h3 class="article-related-title">Related</h3>
				<div class="article-related-cards">
					{#each relatedPosts as post (post.id)}
						<a href={`/articles/${post.slug}`} class="article-related-card">
							<span class="article-related-card-meta">Article</span>
							<span class="article-related-card-title">{post.title}</span>
						</a>
					{/each}
					{#each relatedModels as model (model.id)}
						<a href={`/models/${model.slug}`} class="article-related-card">
							<span class="article-related-card-meta">Model</span>
							<span class="article-related-card-title">{model.title}</span>
						</a>
					{/each}
				</div>
			</aside>
		{/if}

		<div class="article-end" bind:this={endEl}></div>
	</article>

	{#if footer}
		<div class="article-footer">
			{@render footer()}
		</div>
	{/if}
</div>

<style lang="postcss">
	.article-landing {
		max-width: 100%;
	}

	.article-body > .article-title {
		font-family: 'Times New Roman', Times, serif;
		font-size: var(--fs-m);
		font-weight: 700;
		color: #1a1a1a;
		text-align: center;
		line-height: 1.08;
		margin: 0 0 0.5rem;
		text-transform: uppercase;
		letter-spacing: 0.75px;
		break-after: avoid;
	}

	.article-dateline {
		border-top: 1px solid #ccc;
		border-bottom: 1px solid #ccc;
		padding: 0.65rem 0;
		margin: 0 0 0.85rem;
		break-after: avoid;
	}

	.article-dateline .article-meta {
		font-family: 'Times New Roman', Times, serif;
		font-size: var(--fs-xs);
		color: #555;
		text-transform: uppercase;
		letter-spacing: 0.4px;
		line-height: 1.45;
		margin: 0 0 0.45rem;
		text-align: center;
	}

	.article-dateline .article-meta:last-of-type {
		margin-bottom: 0;
	}

	.article-dateline .article-meta--dates {
		display: block;
		margin-bottom: 0.05rem;
	}

	.article-dateline .article-meta--dates span + span {
		margin-left: 0.5rem;
	}

	.article-dateline .article-tags {
		margin: 0;
		text-align: center;
		line-height: 1.6;
	}

	.article-dateline .article-tags .article-tag {
		display: inline-block;
		font-family: 'Times New Roman', Times, serif;
		font-size: calc(var(--fs-xs) * 0.8);
		padding: 0.1rem 0.3rem;
		margin: 0.1rem 0.15rem;
		background-color: #e5e3db;
		color: #555;
		font-style: italic;
		vertical-align: baseline;
	}

	.article-meta-sep {
		color: #aaa;
		font-weight: 400;
	}

	.article-cms-edit-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.2rem 0.55rem;
		border: 1px solid #8b0000;
		border-radius: 3px;
		background: transparent;
		color: #8b0000;
		text-decoration: none;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-size: inherit;
		line-height: 1.2;
		transition:
			background 0.15s ease,
			color 0.15s ease;

		&:hover,
		&:focus-visible {
			background: #8b0000;
			color: #f5f0e6;
			text-decoration: none;
		}
	}

	.article-meta--dates :global(.article-draft-badge) {
		margin-right: 0.15rem;
	}

	.article-share {
		margin: 0.65rem 0 0;
		text-align: center;
	}

	.article-share :global(.share-buttons) {
		justify-content: center;
		margin: 0;
	}

	.article-featured {
		margin-bottom: 1rem;
		max-width: 100%;
	}

	.article-featured :global(.image-container) {
		max-width: 100%;
	}

	.article-rule {
		border: none;
		border-top: 1px solid #ccc;
		margin: 0 0 1rem;
	}

	.article-body {
		font-family: 'Times New Roman', Times, serif;
		font-size: var(--fs-base);
		line-height: 1.42;
		color: #333;
		text-align: justify;
		hyphens: auto;
		hyphenate-limit-chars: 7 3 3;
		padding-bottom: 1.5rem;
		margin-bottom: 0.5rem;
		margin-top: 0.35rem;
		border-bottom: 1px solid #ccc;
		column-count: 1;
		column-gap: 1.75rem;

		@media (min-width: 768px) {
			column-count: 2;
			column-rule: 1px solid #ddd;
		}
	}

	/* Read down one column and on to the next without scrolling back up: the columns are cut into
	   rows that fit between the sticky nav and the bottom of the window. */
	@supports (column-wrap: wrap) {
		@media (min-width: 768px) {
			.article-body {
				--column-row-height: max(26rem, 100dvh - var(--top-bar-offset) - 7rem);

				column-height: var(--column-row-height);
				column-wrap: wrap;
				row-gap: 2.5rem;
				padding-bottom: 0;
				border-bottom: none;
			}

			.article-end {
				column-span: all;
				padding-top: 1.5rem;
				border-bottom: 1px solid #ccc;
			}

			/* Columns can't split an image, so a tall one would leave a gap at the foot of a column.
			   At half a row, text fits around it. */
			.article-lexical :global(.image-container) {
				width: min(100%, var(--column-row-height) * 0.5 * (var(--image-aspect)));
				margin-inline: auto;
			}
		}
	}

	/* Drop cap on the opening paragraph. */
	@supports (initial-letter: 3) or (-webkit-initial-letter: 3) {
		.article-lexical :global(> div > p:first-child) {
			text-indent: 0;
		}

		.article-lexical :global(> div > p:first-child::first-letter) {
			-webkit-initial-letter: 3;
			initial-letter: 3;
			margin-inline-end: 0.4rem;
			font-weight: 700;
			color: #1a1a1a;
		}
	}

	.article-lexical :global(p) {
		margin: 0 0 0.85rem;
	}

	.article-lexical :global(h1),
	.article-lexical :global(h2),
	.article-lexical :global(h3),
	.article-lexical :global(h4) {
		font-family: 'Times New Roman', Times, serif;
		color: #1a1a1a;
		text-align: start;
		break-after: avoid;
	}

	.article-lexical :global(a) {
		color: #8b0000;
	}

	.article-related {
		break-inside: avoid;
		margin: 0 0 0.85rem;
		font-family: 'Times New Roman', Times, serif;
	}

	.article-related-title {
		margin: 0 0 0.55rem;
		font-family: 'Times New Roman', Times, serif;
		font-size: 1.17em;
		font-weight: 700;
		line-height: 1.25;
		color: #1a1a1a;
		break-after: avoid;
	}

	.article-related-cards {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}

	.article-related-card {
		display: block;
		break-inside: avoid;
		padding: 0.5rem 0.65rem;
		border: 1px solid #ccc;
		background: #e5e3db;
		text-decoration: none;
		color: #1a1a1a;

		&:hover .article-related-card-title {
			color: #8b0000;
		}
	}

	.article-related-card-meta {
		display: block;
		margin-bottom: 0.12rem;
		font-size: var(--fs-xs);
		line-height: 1.35;
		letter-spacing: 0.4px;
		text-transform: uppercase;
		color: #888;
	}

	.article-related-card-title {
		display: block;
		font-size: var(--fs-base);
		font-weight: 700;
		line-height: 1.3;
		color: #1a1a1a;
		transition: color 0.15s;
	}

	.article-footer {
		position: relative;
		margin-top: 0.85rem;
		text-align: start;
		font-family: 'Times New Roman', Times, serif;
		max-width: 100%;
	}

	.article-footer :global(.disqus-wrapper) {
		max-width: 100%;
	}
</style>
