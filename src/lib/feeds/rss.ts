/** One entry in an RSS 2.0 feed. Links are absolute. */
export interface RssItem {
	title: string;
	link: string;
	/** Stable id; defaults to `link`. */
	guid?: string;
	description?: string | null;
	pubDate: Date;
	categories?: string[];
	image?: { url: string; type?: string | null } | null;
}

export interface RssChannel {
	title: string;
	description: string;
	/** The human page this feed mirrors, e.g. https://www.itsmillertime.dev/articles. */
	link: string;
	/** Where this feed itself is served, for atom:link rel="self". */
	feedUrl: string;
	items: RssItem[];
}

/** How long readers and the CDN may reuse a feed. */
export const RSS_CACHE_CONTROL = 'public, max-age=900, s-maxage=900, stale-while-revalidate=3600';

export function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

/** Parses a CMS date; null when missing or invalid. */
export function parseDate(value: string | null | undefined): Date | null {
	if (!value) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

function renderItem(item: RssItem): string {
	const lines = [
		`<title>${escapeXml(item.title)}</title>`,
		`<link>${escapeXml(item.link)}</link>`,
		`<guid isPermaLink="${item.guid ? 'false' : 'true'}">${escapeXml(item.guid ?? item.link)}</guid>`,
		`<pubDate>${item.pubDate.toUTCString()}</pubDate>`
	];
	if (item.description) lines.push(`<description>${escapeXml(item.description)}</description>`);
	for (const category of item.categories ?? []) {
		lines.push(`<category>${escapeXml(category)}</category>`);
	}
	if (item.image?.url) {
		const type = item.image.type ? ` type="${escapeXml(item.image.type)}"` : '';
		lines.push(`<media:content url="${escapeXml(item.image.url)}" medium="image"${type} />`);
	}
	return `<item>\n\t\t\t${lines.join('\n\t\t\t')}\n\t\t</item>`;
}

/** Renders an RSS 2.0 document, newest items first. */
export function renderRss(channel: RssChannel): string {
	const items = [...channel.items].sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());
	const lastBuild = items[0]?.pubDate ?? new Date(0);
	return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
	<channel>
		<title>${escapeXml(channel.title)}</title>
		<link>${escapeXml(channel.link)}</link>
		<description>${escapeXml(channel.description)}</description>
		<language>en-us</language>
		<lastBuildDate>${lastBuild.toUTCString()}</lastBuildDate>
		<atom:link href="${escapeXml(channel.feedUrl)}" rel="self" type="application/rss+xml" />
		${items.map(renderItem).join('\n\t\t')}
	</channel>
</rss>
`;
}

export function rssResponse(xml: string): Response {
	return new Response(xml, {
		headers: {
			'Content-Type': 'application/rss+xml; charset=utf-8',
			'Cache-Control': RSS_CACHE_CONTROL
		}
	});
}
