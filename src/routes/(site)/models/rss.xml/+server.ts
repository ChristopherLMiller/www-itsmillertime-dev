import { parseDate, renderRss, rssResponse, type RssItem } from '#lib/feeds/rss.ts';
import { getPayloadSDK } from '#lib/payload/sdk.server.ts';
import type { Kit, Media, Model } from '#lib/types/payload-types.ts';
import { getMediaUrl } from '#lib/utils/media-url/index.ts';
import type { RequestHandler } from './$types';

const FEED_SIZE = 30;

const STATUS_LABEL: Record<Model['model_meta']['status'], string> = {
	NOT_STARTED: 'Not started',
	IN_PROGRESS: 'In progress',
	COMPLETED: 'Completed'
};

function asMedia(value: number | Media | null | undefined): Media | null {
	return value && typeof value === 'object' ? value : null;
}

function asKit(value: number | Kit | null | undefined): Kit | null {
	return value && typeof value === 'object' ? value : null;
}

/** Finished builds date from completion; ongoing ones from when they were added. */
function modelDate(model: Model): Date {
	const completed =
		model.model_meta.status === 'COMPLETED' ? parseDate(model.model_meta.completionDate) : null;
	return completed ?? parseDate(model.createdAt) ?? new Date(0);
}

function summary(model: Model): string {
	const status = STATUS_LABEL[model.model_meta.status];
	const kit = asKit(model.model_meta.kit);
	// Model titles are usually the kit's full title; only add it when it says something new.
	const kitTitle = kit?.full_title && kit.full_title !== model.title ? kit.full_title : null;
	const log = model.buildLog ?? [];
	const latest = log.at(-1)?.title;
	const parts = [
		`${status}${kitTitle ? ` · ${kitTitle}` : ''}`,
		model.meta?.description,
		log.length
			? `${log.length} build log ${log.length === 1 ? 'entry' : 'entries'}${latest ? `, latest: ${latest}` : ''}.`
			: null
	];
	return parts.filter(Boolean).join('\n\n');
}

export const GET: RequestHandler = async ({ fetch, url }) => {
	// The request's origin, not PUBLIC_URL: that names the bare domain, which doesn't serve the site.
	const site = url.origin;
	const sdk = getPayloadSDK(fetch);

	const { docs } = await sdk.find({
		collection: 'models',
		limit: 100,
		sort: '-updatedAt',
		depth: 1,
		select: {
			title: true,
			slug: true,
			createdAt: true,
			model_meta: true,
			buildLog: { title: true },
			meta: { description: true }
		},
		where: { 'model_meta.status': { not_equals: 'NOT_STARTED' } }
	});

	const items: RssItem[] = (docs as Model[])
		.filter((model) => model.slug)
		.map((model) => {
			const image = asMedia(model.model_meta.featuredImage);
			const isDone = model.model_meta.status === 'COMPLETED';
			const link = `${site}/models/${model.slug}`;
			return {
				// A finished build gets a fresh id so readers show the completion as new.
				guid: `${link}#${isDone ? 'completed' : 'started'}`,
				title: isDone ? `Finished: ${model.title}` : `On the bench: ${model.title}`,
				link,
				description: summary(model),
				pubDate: modelDate(model),
				categories: [STATUS_LABEL[model.model_meta.status]],
				image: image?.url ? { url: getMediaUrl(image.url), type: image.mimeType } : null
			};
		})
		.sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime())
		.slice(0, FEED_SIZE);

	return rssResponse(
		renderRss({
			title: 'ItsMillerTime — Models',
			description: 'Scale model builds: what is on the bench and what is finished.',
			link: `${site}/models`,
			feedUrl: `${site}/models/rss.xml`,
			items
		})
	);
};
