import { invalidate } from '$app/navigation';
import { browser } from '$app/env';
import {
	queryKeysForCmsEvent,
	svelteInvalidationIdsForCmsEvent
} from '#lib/cms-events/queryKeysForEvent.ts';
import { toPublicCmsEvent } from '#lib/cms-events/toPublicEvent.ts';
import type { CmsContentEvent } from '#lib/cms-events/types.ts';
import { setLiveNowPlaying } from '#lib/listening/liveNowPlaying.svelte.ts';
import { isNowPlayingResponse } from '#lib/listening/types.ts';
import { invalidateCachedArticles } from '#lib/pwa/articleOfflineSync.ts';
import type { QueryClient } from '@tanstack/svelte-query';

export function applyCmsContentEvent(queryClient: QueryClient, event: CmsContentEvent): void {
	for (const queryKey of queryKeysForCmsEvent(event)) {
		void queryClient.invalidateQueries({ queryKey: [...queryKey] });
	}

	for (const id of svelteInvalidationIdsForCmsEvent(event)) {
		void invalidate(id);
	}

	if (event.collection === 'posts') {
		invalidateCachedArticles(event.slug ? [event.slug] : undefined);
	}
}

export function subscribeToCmsEvents(queryClient: QueryClient): () => void {
	if (!browser) return () => {};

	const source = new EventSource('/api/cms-events');
	source.onmessage = (message) => {
		let parsed: unknown;
		try {
			parsed = JSON.parse(message.data);
		} catch {
			return;
		}
		if (parsed && typeof parsed === 'object' && 'type' in parsed) {
			if (parsed.type === 'connected') return;
			if (parsed.type === 'now-playing') {
				const data = 'data' in parsed ? parsed.data : null;
				if (isNowPlayingResponse(data)) setLiveNowPlaying(data);
				return;
			}
		}
		const event = toPublicCmsEvent(parsed);
		if (!event) return;
		applyCmsContentEvent(queryClient, event);
	};

	return () => source.close();
}
