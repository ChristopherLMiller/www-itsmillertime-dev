/**
 * Remember the last `max` rendered images, so crawlers re-fetching the same card (Discord, Slack
 * and others each fetch separately) skip the render. Renders in progress are shared too.
 */
export function createRenderCache(max: number) {
	const rendered = new Map<string, Promise<Buffer>>();
	return {
		has: (key: string) => rendered.has(key),
		get(key: string, render: () => Promise<Buffer>): Promise<Buffer> {
			const hit = rendered.get(key);
			if (hit) return hit;
			const pending = render();
			rendered.set(key, pending);
			// A failed render must not stick.
			pending.catch(() => rendered.delete(key));
			if (rendered.size > max) {
				const oldest = rendered.keys().next().value;
				if (oldest !== undefined) rendered.delete(oldest);
			}
			return pending;
		}
	};
}
