import { PUBLIC_PAYLOAD_URL } from '$app/env/public';

export type BggCollection = {
	games: unknown[];
	total: number;
	error?: string;
	/** BGG is still preparing the collection; ask again in a few seconds. */
	pending?: boolean;
};

const FRESH_MS = 60 * 60_000;
const MAX_AGE_MS = 24 * 60 * 60_000;
/** Usernames come from the URL, so the size must be bounded. */
const MAX_ENTRIES = 20;

const cache = new Map<string, { value: BggCollection; storedAt: number }>();
const inflight = new Map<string, Promise<BggCollection>>();

async function fetchCollection(username: string): Promise<BggCollection> {
	const none = { games: [], total: 0 };
	try {
		const url = `${PUBLIC_PAYLOAD_URL.replace(/\/$/, '')}/api/bgg/collection?username=${encodeURIComponent(username)}&stats=1`;
		const response = await fetch(url);
		// BGG queues the first request for a collection. The page polls instead of waiting here.
		if (response.status === 202) return { ...none, pending: true };
		if (!response.ok) {
			console.error('BGG API Error:', response.status, await response.text());
			return { ...none, error: `BGG API returned ${response.status}.` };
		}
		const data = await response.json();
		if (data.error) return { ...none, error: data.error };
		const games = data.docs ?? [];
		return { games, total: data.totalDocs ?? games.length };
	} catch (error) {
		console.error('Error fetching BGG collection:', error);
		return { ...none, error: 'Failed to load collection' };
	}
}

function refresh(key: string, username: string): Promise<BggCollection> {
	const existing = inflight.get(key);
	if (existing) return existing;
	const promise = fetchCollection(username)
		.then((value) => {
			if (!value.error && !value.pending) {
				cache.delete(key);
				cache.set(key, { value, storedAt: Date.now() });
				if (cache.size > MAX_ENTRIES) {
					const oldest = cache.keys().next().value;
					if (oldest !== undefined) cache.delete(oldest);
				}
			}
			return value;
		})
		.finally(() => inflight.delete(key));
	inflight.set(key, promise);
	return promise;
}

/** Collections change rarely: serve the cached copy for a day, refreshing it after an hour. */
export async function loadBggCollection(username: string): Promise<BggCollection> {
	const key = username.trim().toLowerCase();
	const entry = cache.get(key);
	const age = entry ? Date.now() - entry.storedAt : Infinity;
	if (!entry || age > MAX_AGE_MS) return refresh(key, username);
	if (age > FRESH_MS) void refresh(key, username);
	return entry.value;
}
