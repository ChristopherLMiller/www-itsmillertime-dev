import { loadSessionFromEvent } from '#lib/auth/loadSession.server.ts';
import { galleriesListQueryFromUrl } from '#lib/cache/galleryCache.ts';
import { loadGalleriesListPageData } from '#lib/cache/galleryCache.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { fetch, request, url } = event;
	const query = galleriesListQueryFromUrl(url);
	const session = await loadSessionFromEvent(event);
	const initialGalleries = await loadGalleriesListPageData(
		query.page,
		query.limit,
		query.category,
		query.tag,
		{ fetch, request, user: session?.user }
	);

	return { query, initialGalleries };
};
