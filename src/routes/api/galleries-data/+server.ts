import { getMergedSessionUser } from '#lib/auth/requireAdmin.server.ts';
import { galleriesListQueryFromUrl } from '#lib/cache/galleryCache.ts';
import { loadGalleriesListPageData } from '#lib/cache/galleryCache.server.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	const { url, fetch, request } = event;
	const query = galleriesListQueryFromUrl(url);
	const user = await getMergedSessionUser(event);
	// An error makes the browser keep the albums it has, rather than swap in the public list.
	if (event.locals.sessionUncertain) error(503, 'Could not confirm your session');

	return json(
		await loadGalleriesListPageData(query.page, query.limit, query.category, query.tag, {
			fetch,
			request,
			user
		})
	);
};
