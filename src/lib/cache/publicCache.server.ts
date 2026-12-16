import { hasBetterAuthCookie } from '#lib/auth/hasBetterAuthCookie.ts';

/**
 * In-process cache of CMS content for signed-out visitors, who all see the same thing.
 * Any CMS change clears it (see `cms-events/hub.server.ts`). The TTL covers missed events.
 */
const LIVE_TTL_MS = 5 * 60_000;
/** Used while the CMS event stream is down, when changes cannot clear the cache. */
const OFFLINE_TTL_MS = 60_000;
/** Keys include visitor-supplied filters and slugs, so the size must be bounded. */
const MAX_ENTRIES = 100;

type CmsRequestOptions = { fetch?: typeof globalThis.fetch; request?: Request };

const entries = new Map<string, { value: unknown; storedAt: number }>();
const inflight = new Map<string, Promise<unknown>>();
let generation = 0;
let live = false;

export function clearPublicCache(): void {
	generation += 1;
	entries.clear();
	inflight.clear();
}

/** Called by the CMS event hub. Changes made while disconnected were missed, so start clean. */
export function setPublicCacheLive(isLive: boolean): void {
	if (isLive) clearPublicCache();
	live = isLive;
}

/**
 * Run `load` through the cache when the visitor is signed out. Signed-in requests always go to
 * the CMS. The cached call gets no request or options, so nothing from one visitor (cookies,
 * draft access) can reach another. Missing documents (`null`) and errors are not cached.
 */
export async function cachedForAnonymous<T, O extends CmsRequestOptions>(
	key: string,
	options: O,
	load: (options: O | Record<string, never>) => Promise<T>
): Promise<T> {
	if (hasBetterAuthCookie(options.request?.headers.get('cookie'))) return load(options);

	const entry = entries.get(key);
	if (entry && Date.now() - entry.storedAt < (live ? LIVE_TTL_MS : OFFLINE_TTL_MS)) {
		// Re-insert so the least recently used entry stays first in line for eviction.
		entries.delete(key);
		entries.set(key, entry);
		return entry.value as T;
	}

	const existing = inflight.get(key);
	if (existing) return existing as Promise<T>;

	const startedIn = generation;
	const promise = load({})
		.then((value) => {
			// Content changed while loading: this copy may already be out of date.
			if (value != null && startedIn === generation) {
				entries.delete(key);
				entries.set(key, { value, storedAt: Date.now() });
				if (entries.size > MAX_ENTRIES) {
					const oldest = entries.keys().next().value;
					if (oldest !== undefined) entries.delete(oldest);
				}
			}
			return value;
		})
		.finally(() => {
			if (inflight.get(key) === promise) inflight.delete(key);
		});
	inflight.set(key, promise);
	return promise;
}
