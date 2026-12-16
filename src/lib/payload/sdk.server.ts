/**
 * Server-only Payload SDK. Import this from `+page.server.ts`, `+server.ts`, etc.
 * Requests go straight to the Payload REST API (no cache layer).
 */
import { PayloadSDK } from '@payloadcms/sdk';
import type { Config } from '#lib/types/payload-types.ts';
import { createPayloadInnerFetch, payloadSdkBaseInit } from '#lib/payload.ts';
import { getPayloadApiBaseUrl } from '#lib/payload/api-base-url.server.ts';

let anonymousSdk: PayloadSDK<Config> | null = null;

function createSDK(fetch?: typeof globalThis.fetch, request?: Request) {
	const { innerFetch } = createPayloadInnerFetch(fetch, request);
	return new PayloadSDK<Config>({
		baseURL: getPayloadApiBaseUrl(),
		fetch: innerFetch,
		baseInit: payloadSdkBaseInit
	});
}

/**
 * Pass `request` to act as the visitor. Without it the calls are anonymous and share one SDK,
 * which must not hold on to the `event.fetch` of whichever request happened to come first.
 */
export function getPayloadSDK(fetch?: typeof globalThis.fetch, request?: Request) {
	if (request) return createSDK(fetch, request);
	anonymousSdk ??= createSDK();
	return anonymousSdk;
}
