import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async function GET({ setHeaders, url }) {
	// The request's origin, not PUBLIC_URL: that names the bare domain, which doesn't serve the site.
	const PUBLIC_URL = url.origin;
	const robotsTxt = `
  User-agent: *
  Disallow: /admin
  Disallow: /api

  Sitemap: ${PUBLIC_URL}/sitemap.xml
`;

	setHeaders({
		'Cache-Control': 'max-age=0, s-maxage=3600',
		'Content-Type': 'text/plain'
	});

	return new Response(robotsTxt);
};
