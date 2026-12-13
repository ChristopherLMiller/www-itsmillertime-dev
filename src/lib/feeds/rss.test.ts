import { describe, expect, it } from 'vitest';
import { escapeXml, parseDate, renderRss } from './rss.ts';

describe('rss', () => {
	it('escapes XML special characters', () => {
		expect(escapeXml(`Tom & Jerry's <"best">`)).toBe(
			'Tom &amp; Jerry&apos;s &lt;&quot;best&quot;&gt;'
		);
	});

	it('parses dates and rejects bad ones', () => {
		expect(parseDate('2026-01-02T03:04:05.000Z')?.toISOString()).toBe('2026-01-02T03:04:05.000Z');
		expect(parseDate('nope')).toBeNull();
		expect(parseDate(null)).toBeNull();
	});

	it('renders a channel with items newest first', () => {
		const xml = renderRss({
			title: 'Articles',
			description: 'Posts',
			link: 'https://www.example.dev/articles',
			feedUrl: 'https://www.example.dev/articles/rss.xml',
			items: [
				{
					title: 'Older',
					link: 'https://www.example.dev/articles/older',
					pubDate: new Date('2026-01-01T00:00:00Z')
				},
				{
					title: 'Newer & better',
					link: 'https://www.example.dev/articles/newer',
					description: 'A <b>bold</b> claim',
					pubDate: new Date('2026-02-01T00:00:00Z'),
					categories: ['Reviews'],
					image: { url: 'https://media.example.dev/a.jpg', type: 'image/jpeg' }
				}
			]
		});

		expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
		expect(xml).toContain(
			'<atom:link href="https://www.example.dev/articles/rss.xml" rel="self" type="application/rss+xml" />'
		);
		expect(xml.indexOf('Newer &amp; better')).toBeLessThan(xml.indexOf('Older'));
		expect(xml).toContain('<description>A &lt;b&gt;bold&lt;/b&gt; claim</description>');
		expect(xml).toContain('<category>Reviews</category>');
		expect(xml).toContain(
			'<media:content url="https://media.example.dev/a.jpg" medium="image" type="image/jpeg" />'
		);
		expect(xml).toContain('<lastBuildDate>Sun, 01 Feb 2026 00:00:00 GMT</lastBuildDate>');
		expect(xml).toContain('<guid isPermaLink="true">https://www.example.dev/articles/older</guid>');
	});
});
