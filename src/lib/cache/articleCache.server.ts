import {
	buildArticlePageMeta,
	type ArticlePageMeta,
	type ArticleRelatedModel
} from '#lib/cache/articleCache.ts';
import { cachedForAnonymous } from '#lib/cache/publicCache.server.ts';
import { getPayloadSDK } from '#lib/payload/sdk.server.ts';
import type { Post } from '#lib/types/payload-types.ts';
import { mergeRelatedLinks, toRelatedLinks } from '#lib/utils/relatedResources.ts';

export type ArticlePageLoadOptions = {
	/** When true, allow draft posts (admin preview). Requires auth cookies via fetch/request. */
	includeDrafts?: boolean;
	fetch?: typeof globalThis.fetch;
	request?: Request;
};

function isReadableArticle(
	article: Post | null | undefined,
	includeDrafts: boolean
): article is Post {
	if (!article) return false;
	if (includeDrafts) return true;
	return article._status === 'published';
}

export { buildArticlePageMeta };

async function fetchArticleByIdFromCMS(
	articleId: number | string,
	options: ArticlePageLoadOptions = {}
): Promise<Post | null> {
	const { includeDrafts = false, fetch, request } = options;
	const sdk = getPayloadSDK(fetch, request);
	return sdk.findByID({
		collection: 'posts',
		id: articleId,
		depth: 1,
		disableErrors: true,
		...(includeDrafts ? { draft: true } : {})
	});
}

/** Models that list this article under top-level relatedPosts (editable from either side). */
async function fetchModelsRelatedToArticle(
	articleId: number | string,
	options: ArticlePageLoadOptions = {}
): Promise<ArticleRelatedModel[]> {
	const { fetch, request } = options;
	const sdk = getPayloadSDK(fetch, request);
	const result = await sdk.find({
		collection: 'models',
		limit: 50,
		depth: 0,
		select: {
			id: true,
			title: true,
			slug: true
		},
		where: {
			relatedPosts: {
				equals: articleId
			}
		}
	});

	return toRelatedLinks(result.docs);
}

async function resolveArticleId(
	slug: string,
	options: ArticlePageLoadOptions = {}
): Promise<number | string | null> {
	const { includeDrafts = false, fetch, request } = options;
	const sdk = getPayloadSDK(fetch, request);
	const postLookup = await sdk.find({
		collection: 'posts',
		limit: 1,
		// PostsSelect has no `id` field; Payload still returns document ids.
		select: {
			slug: true
		},
		...(includeDrafts ? { draft: true } : {}),
		where: {
			and: [
				...(includeDrafts
					? []
					: [
							{
								_status: {
									equals: 'published'
								}
							}
						]),
				{
					slug: {
						equals: slug
					}
				}
			]
		}
	});

	if (postLookup.totalDocs === 0) return null;
	return postLookup.docs[0]?.id ?? null;
}

export type ArticlePageDataResult = {
	article: Post;
	meta: ArticlePageMeta;
	relatedModels: ArticleRelatedModel[];
};

async function fetchArticlePageData(
	slug: string,
	origin: string,
	options: ArticlePageLoadOptions
): Promise<ArticlePageDataResult | null> {
	const includeDrafts = options.includeDrafts === true;
	const articleId = await resolveArticleId(slug, options);
	if (articleId == null) return null;

	const doc = await fetchArticleByIdFromCMS(articleId, options);
	if (!isReadableArticle(doc, includeDrafts)) return null;

	const relatedModels = mergeRelatedLinks(
		toRelatedLinks(doc.relatedModels),
		await fetchModelsRelatedToArticle(articleId, options)
	);

	return {
		article: doc,
		meta: buildArticlePageMeta(doc, origin, slug),
		relatedModels
	};
}

export function loadArticlePageData(
	slug: string,
	origin: string,
	options: ArticlePageLoadOptions = {}
): Promise<ArticlePageDataResult | null> {
	return cachedForAnonymous(`article:${origin}:${slug}`, options, (o) =>
		fetchArticlePageData(slug, origin, o)
	);
}
