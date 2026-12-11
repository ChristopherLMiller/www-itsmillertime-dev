import { getParentSession } from '#lib/auth/parentSession.ts';
import { isAdminRole } from '#lib/auth/requireAdmin.server.ts';
import { modelsListQueryFromUrl } from '#lib/cache/modelCache.ts';
import { loadModelsListPageData } from '#lib/cache/modelCache.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { url, fetch, request, parent } = event;
	const query = modelsListQueryFromUrl(url);
	const session = await getParentSession(parent);
	const includeNotStarted = isAdminRole(session?.user ?? null);

	const initialModels = await loadModelsListPageData(query, {
		includeNotStarted,
		fetch,
		request
	});

	return { query, initialModels, includeNotStarted };
};
