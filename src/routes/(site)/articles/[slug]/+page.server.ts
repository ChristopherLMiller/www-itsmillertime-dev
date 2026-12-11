import { getParentSession } from '#lib/auth/parentSession.ts';
import { isAdminRole } from '#lib/auth/requireAdmin.server.ts';
import { loadArticlePageData } from '#lib/cache/articleCache.server.ts';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { params, url, fetch, request, parent } = event;
	const session = await getParentSession(parent);
	const includeDrafts = isAdminRole(session?.user ?? null);

	const initialArticle = await loadArticlePageData(params.slug, url.origin, {
		includeDrafts,
		fetch,
		request
	});
	if (!initialArticle) {
		throw error(404, 'Article not found');
	}

	return {
		slug: params.slug,
		initialArticle,
		includeDrafts,
		/** Keep top-level meta for SSR `<Meta>` before pageMetaOverride runs. */
		meta: initialArticle.meta
	};
};
