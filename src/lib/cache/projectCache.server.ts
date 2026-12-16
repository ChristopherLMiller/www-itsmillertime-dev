import {
	normalizeProjectsQuery,
	type ProjectsCacheData,
	type ProjectsListMeta
} from '#lib/cache/projectCache.ts';
import { cachedForAnonymous } from '#lib/cache/publicCache.server.ts';
import { getPayloadSDK } from '#lib/payload/sdk.server.ts';
import type { Project } from '#lib/types/payload-types.ts';

async function fetchProjectsFromCMS(page: number, limit: number): Promise<ProjectsCacheData> {
	const sdk = getPayloadSDK();
	const { docs: projects, ...meta } = await sdk.find({
		collection: 'projects',
		limit,
		page,
		sort: '-createdAt',
		depth: 1,
		select: {
			projectStatus: true,
			category: true,
			technologies: true,
			version: true,
			title: true,
			shortDescription: true,
			content: true,
			links: true,
			screenshots: true,
			createdAt: true
		},
		where: {
			_status: { not_equals: 'draft' }
		}
	});

	return {
		projects: projects as Project[],
		meta: meta as ProjectsListMeta
	};
}

export type ProjectsPageDataResult = ProjectsCacheData & {
	page: number;
	limit: number;
};

export async function loadProjectsPageData(
	pageRaw: number,
	limitRaw: number
): Promise<ProjectsPageDataResult> {
	const { page, limit } = normalizeProjectsQuery(pageRaw, limitRaw);
	const payload = await cachedForAnonymous(`projects:${page}:${limit}`, {}, () =>
		fetchProjectsFromCMS(page, limit)
	);

	return {
		...payload,
		page,
		limit
	};
}
