import { getMergedSessionUser, isAdminRole } from '#lib/auth/requireAdmin.server.ts';
import { loadArticlesListPageData } from '#lib/cache/articleListCache.server.ts';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	const { url, fetch, request } = event;
	const page = Number(url.searchParams.get('page')) || 1;
	const limit = Number(url.searchParams.get('limit')) || 25;
	const category = url.searchParams.get('category') || undefined;
	const tag = url.searchParams.get('tag') || undefined;
	const sort = url.searchParams.get('sort') || undefined;

	const user = await getMergedSessionUser(event);
	const includeDrafts = isAdminRole(user);

	const result = await loadArticlesListPageData(page, limit, category, tag, sort, {
		includeDrafts,
		fetch,
		request
	});

	return json(result);
};
