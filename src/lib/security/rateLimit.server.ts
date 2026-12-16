import type { RequestEvent } from '@sveltejs/kit';

/** Stop tracking new clients past this many, so a flood of addresses cannot use up memory. */
const MAX_CLIENTS = 10_000;

/**
 * Who to count requests against. Behind Cloudflare the socket address is the proxy's, the same
 * for everyone, so use the address Cloudflare reports. One IPv6 user controls a whole /64.
 */
export function clientKey(event: Pick<RequestEvent, 'request' | 'getClientAddress'>): string {
	const address = event.request.headers.get('cf-connecting-ip') ?? event.getClientAddress();
	if (!address.includes(':') || address.includes('.')) return address;
	const [head, tail] = address.split('::');
	const groups = head ? head.split(':') : [];
	if (tail !== undefined) {
		const rest = tail ? tail.split(':') : [];
		while (groups.length + rest.length < 8) groups.push('0');
		groups.push(...rest);
	}
	return groups
		.slice(0, 4)
		.map((group) => group.toLowerCase().replace(/^0+(?=.)/, ''))
		.join(':');
}

/** Fixed-window limiter. Returns 0 when allowed, otherwise the seconds until the window ends. */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
	const windows = new Map<string, { count: number; endsAt: number }>();

	return (key: string): number => {
		const now = Date.now();
		const current = windows.get(key);
		if (current && current.endsAt > now) {
			current.count += 1;
			return current.count > limit ? Math.ceil((current.endsAt - now) / 1000) : 0;
		}
		if (windows.size >= MAX_CLIENTS) {
			for (const [other, window] of windows) if (window.endsAt <= now) windows.delete(other);
			if (windows.size >= MAX_CLIENTS) windows.clear();
		}
		windows.set(key, { count: 1, endsAt: now + windowMs });
		return 0;
	};
}
