import {
	normalizeGalleriesQuery,
	type GalleriesListCacheData,
	type GalleriesListQuery,
	type GalleriesListPagination,
	type GalleryAlbumCacheData,
	type GalleryAlbumImageDoc,
	type GalleryAlbumPageDoc
} from '#lib/cache/galleryCache.ts';
import { cachedForAnonymous } from '#lib/cache/publicCache.server.ts';
import { getPayloadSDK } from '#lib/payload/sdk.server.ts';
import type {
	GalleryAlbum,
	GalleryCategory,
	GalleryImage,
	GalleryTag
} from '#lib/types/payload-types.ts';
import {
	canAccessGallerySettings,
	mediaRequiresAuthProxy,
	type GalleryAccessUser
} from '#lib/utils/gallery-access/index.ts';

export const GALLERY_ALBUM_IMAGE_BATCH_SIZE = 30;

export type GalleryLoadOptions = {
	fetch?: typeof globalThis.fetch;
	request?: Request;
	user?: GalleryAccessUser | null;
};

const albumSettingsSelect = {
	isNsfw: true,
	visibility: true,
	permittedRoles: true,
	allowedUsers: true,
	defaultSort: true
} as const;

/**
 * The CMS answers as if signed out when its own session lookup fails, with no error to tell the
 * two apart. If a signed-in visitor gets a result that looks signed out, ask once more.
 */
async function retryIfSignedOut<T>(
	user: GalleryAccessUser | null | undefined,
	load: () => Promise<T>,
	looksSignedOut: (result: T) => boolean
): Promise<T> {
	const result = await load();
	return user && looksSignedOut(result) ? load() : result;
}

const COVER_SIZE_KEYS = ['thumbnail', 'small', 'medium', 'large', 'xlarge'] as const;

/** Keep what the landing page renders. The full image carries its EXIF, most of the page's weight. */
export function slimAlbumCover(image: number | GalleryImage | null | undefined) {
	if (image == null || typeof image !== 'object') return image;
	const sizes: Record<string, unknown> = {};
	for (const key of COVER_SIZE_KEYS) {
		const size = image.sizes?.[key];
		if (!size?.url) continue;
		sizes[key] = {
			url: size.url,
			width: size.width,
			height: size.height,
			mimeType: size.mimeType
		};
	}
	return {
		id: image.id,
		alt: image.alt,
		url: image.url,
		thumbnailURL: image.thumbnailURL,
		filename: image.filename,
		mimeType: image.mimeType,
		width: image.width,
		height: image.height,
		blurhash: image.blurhash,
		settings: { isNsfw: image.settings?.isNsfw, visibility: image.settings?.visibility },
		sizes
	};
}

export async function loadGalleriesListPageData(
	pageRaw: number,
	limitRaw: number,
	categoryRaw?: string | null,
	tagRaw?: string | null,
	options: GalleryLoadOptions = {}
): Promise<GalleriesListCacheData> {
	const query = normalizeGalleriesQuery(pageRaw, limitRaw, categoryRaw, tagRaw);
	return cachedForAnonymous(`galleries:${JSON.stringify(query)}`, options, (o) =>
		fetchGalleriesList(query, o)
	);
}

async function fetchGalleriesList(
	query: GalleriesListQuery,
	options: GalleryLoadOptions
): Promise<GalleriesListCacheData> {
	const { fetch, request, user } = options;
	const sdk = getPayloadSDK(fetch, request);

	const findAlbums = () =>
		sdk.find({
			collection: 'gallery-albums',
			sort: '-createdAt',
			limit: query.limit,
			page: query.page,
			depth: 1,
			select: {
				slug: true,
				title: true,
				settings: {
					isNsfw: true,
					visibility: true
				},
				meta: {
					description: true,
					image: true
				}
			},
			where: {
				and: [
					{
						'settings.category.slug': {
							equals: query.category || undefined
						}
					},
					{
						'settings.tags.slug': {
							contains: query.tag || undefined
						}
					}
				]
			}
		});

	const [galleriesData, categoriesData, tagsData] = await Promise.all([
		retryIfSignedOut(user, findAlbums, (r) =>
			r.docs.every((album) => !mediaRequiresAuthProxy(album.settings))
		),
		sdk.find({
			collection: 'gallery-categories',
			limit: 100,
			sort: 'title',
			select: { id: true, slug: true, title: true }
		}),
		sdk.find({
			collection: 'gallery-tags',
			limit: 100,
			sort: 'title',
			select: { id: true, slug: true, title: true }
		})
	]);

	const { docs: galleries, ...meta } = galleriesData;

	return {
		query,
		galleries: galleries.map((album) => ({
			...album,
			meta: { ...album.meta, image: slimAlbumCover(album.meta?.image) }
		})) as GalleryAlbum[],
		meta: meta as GalleriesListPagination,
		categories: categoriesData.docs as GalleryCategory[],
		tags: tagsData.docs as GalleryTag[]
	};
}

async function fetchGalleryAlbumPageData(
	slug: string,
	origin: string,
	options: GalleryLoadOptions
): Promise<GalleryAlbumCacheData | null> {
	const { fetch, request, user = null } = options;
	const sdk = getPayloadSDK(fetch, request);

	const findAlbum = () =>
		sdk.find({
			collection: 'gallery-albums',
			where: {
				slug: {
					equals: slug
				}
			},
			limit: 1,
			depth: 2,
			select: {
				slug: true,
				title: true,
				settings: {
					...albumSettingsSelect,
					category: true,
					tags: true
				},
				content: true,
				meta: {
					description: true,
					title: true,
					image: true
				},
				createdAt: true,
				updatedAt: true
			}
		});

	const galleriesData = await retryIfSignedOut(user, findAlbum, (r) => r.docs.length === 0);
	const gallery = galleriesData.docs[0];
	if (!gallery || !canAccessGallerySettings(gallery.settings, user)) {
		return null;
	}

	const imageSort = gallery.settings?.defaultSort ?? '-createdAt';
	const findImages = () =>
		sdk.find({
			collection: 'gallery-images',
			where: {
				albums: {
					contains: gallery.id
				}
			},
			sort: imageSort,
			limit: GALLERY_ALBUM_IMAGE_BATCH_SIZE,
			page: 1,
			depth: 0,
			select: {
				id: true,
				width: true,
				height: true,
				blurhash: true,
				medusaProductId: true,
				settings: { isNsfw: true }
			}
		});

	const imagesData = await retryIfSignedOut(user, findImages, (r) => r.totalDocs === 0);

	const galleryWithPagedImages = {
		...gallery,
		meta: gallery.meta,
		images: {
			docs: imagesData.docs as GalleryAlbumImageDoc[],
			totalDocs: imagesData.totalDocs,
			hasNextPage: Boolean(imagesData.hasNextPage),
			nextPage: imagesData.nextPage ?? null,
			page: imagesData.page ?? 1,
			totalPages: imagesData.totalPages ?? 1
		}
	} as GalleryAlbumPageDoc;

	const metaImage = typeof gallery.meta?.image === 'object' ? gallery.meta.image : null;

	return {
		slug,
		gallery: galleryWithPagedImages,
		meta: {
			title: gallery.title,
			metaTitle: gallery.meta?.title ?? gallery.title,
			description: gallery.meta?.description ?? undefined,
			metaDescription: gallery.meta?.description ?? undefined,
			image: metaImage,
			metaImage,
			canonicalURL: `${origin}/galleries/${slug}`
		}
	};
}

export function loadGalleryAlbumPageData(
	slug: string,
	origin: string,
	options: GalleryLoadOptions = {}
): Promise<GalleryAlbumCacheData | null> {
	return cachedForAnonymous(`gallery:${origin}:${slug}`, options, (o) =>
		fetchGalleryAlbumPageData(slug, origin, o)
	);
}

export { albumSettingsSelect };
