import { parseDate, renderRss, rssResponse, type RssItem } from '#lib/feeds/rss.ts';
import { getPayloadSDK } from '#lib/payload/sdk.server.ts';
import type { Media, Post, PostsCategory } from '#lib/types/payload-types.ts';
import { getMediaUrl } from '#lib/utils/media-url/index.ts';
import type { RequestHandler } from './$types';

/** How many of the newest articles the feed carries. */
const FEED_SIZE = 30;

/** Payload exposes publishedAt on versioned posts even though the generated type omits it. */
type FeedPost = Post & { publishedAt?: string | null };

function publishedDate(post: FeedPost): Date {
	return (
		parseDate(post.publishedAt) ??
		parseDate(post.originalPublicationDate) ??
		parseDate(post.createdAt) ??
		new Date(0)
	);
}

function asMedia(value: Post['featuredImage']): Media | null {
	return value && typeof value === 'object' ? value : null;
}

function asCategory(value: Post['category']): PostsCategory | null {
	return value && typeof value === 'object' ? value : null;
}

export const GET: RequestHandler = async ({ fetch, url }) => {
	// The request's origin, not PUBLIC_URL: that names the bare domain, which doesn't serve the site.
	const site = url.origin;
	const sdk = getPayloadSDK(fetch);

	// Published only, and never draft: true (that returns each post's newest draft).
	const { docs } = await sdk.find({
		collection: 'posts',
		limit: 100,
		sort: '-createdAt',
		depth: 1,
		select: {
			publishedAt: true,
			slug: true,
			title: true,
			subheading: true,
			featuredImage: true,
			createdAt: true,
			originalPublicationDate: true,
			category: true,
			meta: { description: true, image: true }
		},
		where: { _status: { equals: 'published' } }
	});

	const items: RssItem[] = (docs as FeedPost[])
		.filter((post) => post.slug)
		.map((post) => {
			const image = asMedia(post.featuredImage) ?? asMedia(post.meta?.image ?? null);
			const category = asCategory(post.category);
			return {
				title: post.title,
				link: `${site}/articles/${post.slug}`,
				description: post.subheading || post.meta?.description || null,
				pubDate: publishedDate(post),
				categories: category?.title ? [category.title] : [],
				image: image?.url ? { url: getMediaUrl(image.url), type: image.mimeType } : null
			};
		})
		.sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime())
		.slice(0, FEED_SIZE);

	return rssResponse(
		renderRss({
			title: 'ItsMillerTime — Articles',
			description: 'Articles on web development, scale models and whatever else I am into.',
			link: `${site}/articles`,
			feedUrl: `${site}/articles/rss.xml`,
			items
		})
	);
};
