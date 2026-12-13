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

/**
 * Hidden this long, the stream is reopened on return instead of trusted: mobile browsers
 * (Android Chrome, iOS Safari) freeze the tab and drop the socket when the phone locks,
 * yet can leave the EventSource looking open, so no pushes (or error/reconnect) arrive.
 */
const RECONNECT_AFTER_HIDDEN_MS = 10_000;

export function subscribeToCmsEvents(queryClient: QueryClient): () => void {
	if (!browser) return () => {};

	const onMessage = (message: MessageEvent) => {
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

	let source: EventSource | null = null;
	const connect = () => {
		source?.close();
		source = new EventSource('/api/cms-events');
		source.onmessage = onMessage;
	};

	let hiddenAt: number | null = null;
	const onVisibilityChange = () => {
		if (document.visibilityState === 'hidden') {
			hiddenAt = Date.now();
			return;
		}
		const wasHiddenLong = hiddenAt !== null && Date.now() - hiddenAt >= RECONNECT_AFTER_HIDDEN_MS;
		hiddenAt = null;
		if (wasHiddenLong || source?.readyState === EventSource.CLOSED) connect();
	};
	/** Restored from the back/forward cache: the old connection is gone. */
	const onPageShow = (event: PageTransitionEvent) => {
		if (event.persisted) connect();
	};

	connect();
	document.addEventListener('visibilitychange', onVisibilityChange);
	window.addEventListener('pageshow', onPageShow);
	window.addEventListener('online', connect);

	return () => {
		document.removeEventListener('visibilitychange', onVisibilityChange);
		window.removeEventListener('pageshow', onPageShow);
		window.removeEventListener('online', connect);
		source?.close();
		source = null;
	};
}
