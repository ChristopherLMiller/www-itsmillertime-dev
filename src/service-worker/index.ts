import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

const sw = self as unknown as ServiceWorkerGlobalScope;

const CACHE = `articles-offline-${version}`;

/** OG / server-only assets in `static/` — do not precache (multi‑MB). */
const PRECACHE_EXCLUDE = new Set(['logo-new.png', 'ImpactLabel-lVYZ.ttf']);

/** Build output and `static/` files, as URLs (`$app/manifest` paths are base-relative). */
const ASSETS = [
	// The browser fetches and caches the few fonts a page uses; don't download every subset.
	...immutable
		.filter(({ path }) => !/\.woff2?$/.test(path))
		.map(({ path }) => asset(path as AssetPath)),
	...assets.filter(({ path }) => !PRECACHE_EXCLUDE.has(path)).map(({ path }) => asset(path))
];

const SW_PRECACHE_ARTICLES = 'PRECACHE_ARTICLES';
const SW_PRECACHE_PATHS = 'PRECACHE_PATHS';
const SW_INVALIDATE_ARTICLES = 'INVALIDATE_ARTICLES';

function articleDataPath(pathname: string): string {
	const normalized = pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
	return `${normalized}/__data.json`;
}

/** Listing API changes often — never serve/store it from the SW cache. */
function isArticlesListApi(url: URL): boolean {
	return url.pathname === '/api/articles-data';
}

/**
 * Blog index document + SvelteKit data payload. Must not use SW cache fallback:
 * during a Node restart the network fails and a stale cached index can show
 * empty/partial article cards until a hard reload.
 */
function isArticlesIndexUrl(url: URL): boolean {
	const { pathname } = url;
	return (
		pathname === '/articles' ||
		pathname === '/articles/' ||
		pathname === '/articles/__data.json' ||
		pathname === '/articles/__data.json/'
	);
}

function isArticleScopeUrl(url: URL): boolean {
	const { pathname } = url;
	if (isArticlesListApi(url) || isArticlesIndexUrl(url)) return false;
	if (pathname.startsWith('/articles/')) return true;
	if (pathname.startsWith('/api/articles/')) return true;
	if (pathname === '/api/layout-data') return true;
	return false;
}

function shouldCacheResponse(response: Response): boolean {
	if (!(response instanceof Response)) return false;
	if (response.status !== 200) return false;
	if (response.headers.get('cache-control')?.includes('no-store')) return false;
	return true;
}

async function safeCachePut(
	cache: Cache,
	key: Request | string,
	response: Response
): Promise<void> {
	if (!shouldCacheResponse(response)) return;

	try {
		await cache.put(key, response.clone());
	} catch {
		// Quota or unsupported entries should never break navigation.
	}
}

async function fetchAndCache(url: string, cache: Cache): Promise<void> {
	const request = new Request(url, { credentials: 'same-origin' });
	const parsed = new URL(url);
	// Never store the blog index in Cache Storage (stale fallback during restarts).
	if (isArticlesIndexUrl(parsed) || isArticlesListApi(parsed)) return;
	if (await cache.match(request)) return;

	try {
		const response = await fetch(request);
		await safeCachePut(cache, request, response);
	} catch {
		// Best-effort precache.
	}
}

async function precacheArticleSlugs(slugs: string[]): Promise<void> {
	const cache = await caches.open(CACHE);
	const origin = sw.location.origin;

	for (const slug of slugs) {
		if (!slug) continue;

		const paths = [
			`/articles/${slug}`,
			`/api/articles/${slug}`,
			articleDataPath(`/articles/${slug}`)
		];

		for (const path of paths) {
			await fetchAndCache(new URL(path, origin).href, cache);
		}
	}
}

async function precacheArticlePaths(paths: string[]): Promise<void> {
	const cache = await caches.open(CACHE);
	const origin = sw.location.origin;

	for (const path of paths) {
		if (!path.startsWith('/articles')) continue;

		for (const urlPath of [path, articleDataPath(path)]) {
			await fetchAndCache(new URL(urlPath, origin).href, cache);
		}

		if (path === '/articles') {
			// Index HTML/__data.json are intentionally not cached (see isArticlesIndexUrl).
			await fetchAndCache(new URL('/api/layout-data', origin).href, cache);
		}
	}
}

sw.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);

			for (const url of ASSETS) {
				try {
					await cache.add(url);
				} catch {
					// One failed asset should not reject the whole install.
				}
			}

			// Take over controlled pages on the next navigation without waiting.
			await sw.skipWaiting();
		})()
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key !== CACHE) await caches.delete(key);
			}
			await sw.clients.claim();
		})()
	);
});

async function invalidateArticleSlugs(slugs: string[]): Promise<void> {
	const cache = await caches.open(CACHE);
	const origin = sw.location.origin;
	const targets =
		slugs.length > 0
			? slugs.flatMap((slug) => [
					`/articles/${slug}`,
					`/api/articles/${slug}`,
					articleDataPath(`/articles/${slug}`)
				])
			: null;

	const requests = await cache.keys();
	await Promise.all(
		requests
			.filter((request) => {
				const url = new URL(request.url);
				if (url.origin !== origin) return false;
				if (targets) {
					return targets.includes(url.pathname);
				}
				return url.pathname.startsWith('/articles/') || url.pathname.startsWith('/api/articles/');
			})
			.map((request) => cache.delete(request))
	);

	if (slugs.length > 0) await precacheArticleSlugs(slugs);
}

sw.addEventListener('message', (event) => {
	const data = event.data as { type?: string; slugs?: string[]; paths?: string[] } | null;
	if (!data?.type) return;

	if (data.type === SW_PRECACHE_ARTICLES && Array.isArray(data.slugs)) {
		void precacheArticleSlugs(data.slugs);
		return;
	}

	if (data.type === SW_PRECACHE_PATHS && Array.isArray(data.paths)) {
		void precacheArticlePaths(data.paths);
		return;
	}

	if (data.type === SW_INVALIDATE_ARTICLES) {
		void invalidateArticleSlugs(Array.isArray(data.slugs) ? data.slugs : []);
	}
});

sw.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;

	const url = new URL(event.request.url);
	if (url.origin !== sw.location.origin) return;

	// Blog index + list API: bypass SW entirely (no cache, no stale fallback).
	if (isArticlesListApi(url) || isArticlesIndexUrl(url)) return;

	const isAsset = ASSETS.includes(url.pathname);
	const isArticle = isArticleScopeUrl(url);

	// Only intercept app assets and article routes. Everything else uses the network normally.
	if (!isAsset && !isArticle) return;

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			const cacheKey = isAsset ? url.pathname : event.request;

			// Network-first for everything we intercept. Cache-first assets were
			// hydrating an old client bundle over correct SSR HTML (correct → revert).
			try {
				const response = await fetch(event.request);

				if (!(response instanceof Response)) {
					throw new Error('invalid response from fetch');
				}

				await safeCachePut(cache, cacheKey, response);
				return response;
			} catch {
				const cached = await cache.match(cacheKey);
				if (cached) return cached;
				throw new Error(`Offline miss for ${url.pathname}`);
			}
		})()
	);
});

export {};
