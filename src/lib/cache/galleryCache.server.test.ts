import { beforeEach, describe, expect, it, vi } from 'vitest';

const find = vi.hoisted(() => vi.fn());
vi.mock('#lib/payload/sdk.server.ts', () => ({ getPayloadSDK: () => ({ find }) }));

import { loadGalleriesListPageData } from './galleryCache.server';

const request = new Request('https://x.test', {
	headers: { cookie: 'better-auth.session_token=a' }
});
const album = (id: number, visibility: string) => ({
	id,
	slug: `a${id}`,
	settings: { visibility },
	meta: {
		image: {
			id,
			url: '/i.jpg',
			exif: { camera: 'x' },
			settings: { visibility, allowedUsers: [1] },
			sizes: { thumbnail: { url: '/t.avif', width: 10, height: 5, mimeType: 'image/avif' } }
		}
	}
});

describe('loadGalleriesListPageData', () => {
	let albumResults: unknown[][];
	let albumCalls: number;
	beforeEach(() => {
		albumCalls = 0;
		find.mockReset().mockImplementation(async ({ collection }: { collection: string }) => {
			if (collection !== 'gallery-albums') return { docs: [] };
			const docs = albumResults[Math.min(albumCalls++, albumResults.length - 1)];
			return { docs, totalDocs: docs.length };
		});
	});

	it('asks again when a signed-in visitor only gets public albums', async () => {
		albumResults = [[album(1, 'ALL')], [album(1, 'ALL'), album(2, 'PRIVILEGED')]];
		const list = await loadGalleriesListPageData(1, 15, null, null, {
			request,
			user: { id: 1, role: ['admin'] }
		});
		expect(list.galleries.map((g) => g.id)).toEqual([1, 2]);
		expect(albumCalls).toBe(2);
	});

	it('asks once when restricted albums came back', async () => {
		albumResults = [[album(2, 'PRIVILEGED')]];
		await loadGalleriesListPageData(1, 15, null, null, { request, user: { id: 1 } });
		expect(albumCalls).toBe(1);
	});

	it('sends covers without EXIF or the access list', async () => {
		albumResults = [[album(2, 'PRIVILEGED')]];
		const list = await loadGalleriesListPageData(1, 15, null, null, { request, user: { id: 1 } });
		const image = list.galleries[0].meta?.image;
		expect(image).not.toHaveProperty('exif');
		expect(image).toMatchObject({
			settings: { visibility: 'PRIVILEGED' },
			sizes: { thumbnail: { url: '/t.avif', width: 10 } }
		});
		expect(JSON.stringify(image)).not.toContain('allowedUsers');
	});
});
