import { readFileSync } from 'fs';
import { join } from 'path';
import satori from 'satori';
import sharp from 'sharp';
import { getPayloadApiBaseUrl } from '#lib/payload/api-base-url.server.ts';
import {
	isNowPlayingResponse,
	type ListeningTrack,
	type RecentResponse
} from '#lib/listening/types.ts';
import type { RequestHandler } from './$types';

/**
 * Share image for /music: the current (or last) track on a dark film-strip
 * band with its sleeve and a vinyl record, like the page hero, plus the
 * all-time listen count. The page links here with a per-track `v` param so
 * social sites fetch a new card when the track changes.
 */

const WIDTH = 1200;
const HEIGHT = 630;
const BAND = '#1d1b19';
const GOLD = '#d9c06b';
const TIMEOUT_MS = 5000;

type Fonts = Parameters<typeof satori>[1]['fonts'];
let fonts: Fonts | null = null;
let logo: string | null = null;

/** Site logo for the blank sleeve (the share fonts have no ♪ glyph). */
function loadLogo(): string {
	logo ??= `data:image/png;base64,${readFileSync(join(process.cwd(), 'static', 'logo-new.png')).toString('base64')}`;
	return logo;
}

function loadFonts(): Fonts {
	if (!fonts) {
		const read = (file: string) => readFileSync(join(process.cwd(), 'static', file));
		fonts = [
			{ name: 'ImpactLabel', data: read('ImpactLabel-lVYZ.ttf'), weight: 700, style: 'normal' },
			{ name: 'Oswald', data: read('Oswald-Medium.ttf'), weight: 500, style: 'normal' },
			{ name: 'PermanentMarker', data: read('PermanentMarker.ttf'), weight: 400, style: 'normal' },
			{ name: 'SpecialElite', data: read('SpecialElite.ttf'), weight: 400, style: 'normal' }
		];
	}
	return fonts;
}

async function getJson(path: string): Promise<unknown> {
	try {
		const res = await fetch(`${getPayloadApiBaseUrl()}/listenbrainz/${path}`, {
			headers: { Accept: 'application/json' },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		return res.ok ? await res.json() : null;
	} catch {
		return null;
	}
}

/** The CMS serves small covers; ask the catalog CDN for a sharper one. */
function largerCover(url: string): string {
	return url
		.replace(/\/\d+x\d+-000000-80-0-0\.jpg$/, '/500x500-000000-80-0-0.jpg')
		.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, '/600x600bb.$1')
		.replace(/-250\.jpg$/, '-500.jpg');
}

async function coverDataUri(url: string | null): Promise<string | null> {
	if (!url) return null;
	try {
		const res = await fetch(largerCover(url), { signal: AbortSignal.timeout(TIMEOUT_MS) });
		if (!res.ok) return null;
		// Normalize to JPEG so satori can always decode it.
		const jpeg = await sharp(Buffer.from(await res.arrayBuffer()))
			.resize(520, 520, { fit: 'cover' })
			.jpeg({ quality: 85 })
			.toBuffer();
		return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
	} catch {
		return null;
	}
}

function truncate(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra = {}): El => ({
	type,
	props: { style, children, ...extra }
});

function sprockets(position: 'top' | 'bottom'): El {
	return h(
		'div',
		{
			position: 'absolute',
			left: 0,
			right: 0,
			[position]: 14,
			display: 'flex',
			justifyContent: 'space-between',
			padding: '0 14px'
		},
		Array.from({ length: 48 }, () =>
			h('div', { width: 11, height: 11, borderRadius: 3, background: '#3b3835' })
		)
	);
}

function record(cover: string | null): El {
	const SIZE = 360;
	const rings = [0.92, 0.8, 0.68, 0.56];
	return h(
		'div',
		{
			position: 'absolute',
			left: 350,
			top: 135,
			width: SIZE,
			height: SIZE,
			borderRadius: SIZE,
			background: '#141312',
			border: '3px solid #0b0a0a',
			display: 'flex',
			alignItems: 'center',
			justifyContent: 'center',
			boxShadow: '8px 12px 30px rgba(0,0,0,0.6)'
		},
		[
			...rings.map((r) =>
				h('div', {
					position: 'absolute',
					left: (SIZE * (1 - r)) / 2 - 3,
					top: (SIZE * (1 - r)) / 2 - 3,
					width: SIZE * r,
					height: SIZE * r,
					borderRadius: SIZE,
					border: '1px solid #2a2725'
				})
			),
			cover
				? h('img', { width: 130, height: 130, borderRadius: 130, objectFit: 'cover' }, undefined, {
						src: cover,
						width: 130,
						height: 130
					})
				: h('div', { width: 130, height: 130, borderRadius: 130, background: '#a3291f' })
		]
	);
}

function card(
	track: ListeningTrack | null,
	isPlaying: boolean,
	cover: string | null,
	total: string | null
): El {
	const sleeve = cover
		? h('img', { width: 400, height: 400, objectFit: 'cover' }, undefined, {
				src: cover,
				width: 400,
				height: 400
			})
		: h(
				'div',
				{
					width: 400,
					height: 400,
					background: '#7a1f17',
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'center',
					padding: 40
				},
				h('img', { width: 320, objectFit: 'contain' }, undefined, { src: loadLogo(), width: 320 })
			);

	const text = h(
		'div',
		{
			position: 'absolute',
			left: 740,
			top: 70,
			width: 420,
			height: 490,
			display: 'flex',
			flexDirection: 'column',
			justifyContent: 'center'
		},
		[
			h(
				'div',
				{
					display: 'flex',
					alignSelf: 'flex-start',
					background: '#111',
					color: '#f3f1ec',
					fontFamily: 'ImpactLabel',
					fontSize: 34,
					padding: '6px 18px',
					borderRadius: 4,
					transform: 'rotate(-2deg)',
					boxShadow: '0 4px 8px rgba(0,0,0,0.5)',
					marginBottom: 34
				},
				'MY MUSIC'
			),
			h(
				'div',
				{
					fontFamily: 'Oswald',
					fontSize: 24,
					letterSpacing: 6,
					color: isPlaying ? GOLD : '#a9a49b',
					marginBottom: 10
				},
				track ? (isPlaying ? 'NOW SPINNING' : 'LAST SPUN') : 'ON THE TURNTABLE'
			),
			h(
				'div',
				{
					fontFamily: 'PermanentMarker',
					fontSize: track && track.name.length > 26 ? 46 : 58,
					lineHeight: 1.15,
					color: '#ffffff'
				},
				truncate(track?.name ?? 'Nothing right now', 44)
			),
			track
				? h(
						'div',
						{ fontFamily: 'Oswald', fontSize: 36, color: '#f3f1ec', marginTop: 14 },
						truncate(track.artist, 26)
					)
				: null,
			track?.album
				? h(
						'div',
						{ fontFamily: 'SpecialElite', fontSize: 26, color: '#a9a49b', marginTop: 6 },
						truncate(track.album, 30)
					)
				: null,
			total
				? h(
						'div',
						{
							fontFamily: 'Oswald',
							fontSize: 26,
							color: GOLD,
							display: 'flex',
							flexDirection: 'column',
							marginTop: 34,
							paddingTop: 18,
							borderTop: '1px dashed rgba(255,255,255,0.25)'
						},
						[
							h('div', {}, total),
							h(
								'div',
								{ fontFamily: 'SpecialElite', fontSize: 20, color: '#a9a49b', marginTop: 4 },
								'itsmillertime.dev/music'
							)
						]
					)
				: null
		].filter(Boolean)
	);

	return h(
		'div',
		{
			width: '100%',
			height: '100%',
			display: 'flex',
			position: 'relative',
			background: BAND
		},
		[
			sprockets('top'),
			sprockets('bottom'),
			record(cover),
			h(
				'div',
				{
					position: 'absolute',
					left: 60,
					top: 115,
					display: 'flex',
					boxShadow: '10px 16px 34px rgba(0,0,0,0.6)'
				},
				sleeve
			),
			text
		]
	);
}

export const GET: RequestHandler = async () => {
	try {
		const [nowBody, recentBody] = await Promise.all([
			getJson('now-playing'),
			getJson('recent?count=1')
		]);
		const nowPlaying = isNowPlayingResponse(nowBody) ? nowBody : null;
		const recent = recentBody as RecentResponse | null;
		const track = nowPlaying?.track ?? recent?.listens?.[0] ?? null;
		const isPlaying = Boolean(nowPlaying?.isPlaying && nowPlaying.track);

		let total: string | null = null;
		if (typeof recent?.totalListens === 'number') {
			const since = recent.firstListenAt
				? ` since ${new Date(recent.firstListenAt * 1000).getUTCFullYear()}`
				: '';
			total = `${new Intl.NumberFormat('en-US').format(recent.totalListens)} listens${since}`;
		}

		const cover = await coverDataUri(track?.image ?? null);
		const svg = await satori(card(track, isPlaying, cover, total) as Parameters<typeof satori>[0], {
			width: WIDTH,
			height: HEIGHT,
			fonts: loadFonts()
		});
		const png = await sharp(Buffer.from(svg)).png().toBuffer();

		return new Response(new Uint8Array(png), {
			headers: {
				'Content-Type': 'image/png',
				// The page's per-track `v` param busts this; a short TTL keeps a bare URL current.
				'Cache-Control': 'public, max-age=300, stale-while-revalidate=600'
			}
		});
	} catch (error) {
		console.error('Error generating music OG image:', error);
		return new Response('Error generating image', { status: 500 });
	}
};
