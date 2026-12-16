import { loadSessionFromEvent } from '#lib/auth/loadSession.server.ts';
import { isAdminRole } from '#lib/auth/requireAdmin.server.ts';
import { modelsListQueryFromUrl } from '#lib/cache/modelCache.ts';
import { loadModelsListPageData } from '#lib/cache/modelCache.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { url, fetch, request } = event;
	const query = modelsListQueryFromUrl(url);
	const session = await loadSessionFromEvent(event);
	const includeNotStarted = isAdminRole(session?.user ?? null);

	const initialModels = await loadModelsListPageData(query, {
		includeNotStarted,
		fetch,
		request
	});

	return { query, initialModels, includeNotStarted };
};
