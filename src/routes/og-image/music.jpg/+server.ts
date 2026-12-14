import { readFileSync } from 'fs';
import { join } from 'path';
import satori from 'satori';
import sharp from 'sharp';
import { getPayloadApiBaseUrl } from '#lib/payload/api-base-url.server.ts';
import {
	MA_NOW_PLAYING_PATH,
	fromMaSnapshot,
	isMaSnapshot
} from '#lib/listening/musicAssistant.ts';
import {
	type ListeningTrack,
	type RecentListen,
	type RecentResponse
} from '#lib/listening/types.ts';
import type { RequestHandler } from './$types';

/**
 * Share image for /music: the current (or last) track's sleeve and vinyl on a
 * dark marquee ringed with bulbs, billed on a concert ticket. The page links here with a
 * per-track `v` param so social sites fetch a new card when the track changes.
 * The route ends in .jpg so Cloudflare caches it like any other image.
 */

const WIDTH = 1200;
const HEIGHT = 630;
const BAND = '#1d1b19';
const INK = '#1d1b19';
const RED = '#a3291f';
const PAPER = '#f4ead5';
const MUTED = '#7c7263';
const TIMEOUT_MS = 5000;
/** Matches the CMS's listening timezone default, for the ticket date. */
const TIME_ZONE = 'America/New_York';

type Fonts = Parameters<typeof satori>[1]['fonts'];
let fonts: Fonts | null = null;
let logo: string | null = null;

const staticFile = (file: string) => readFileSync(join(process.cwd(), 'static', file));

/** Site logo for the blank sleeve when there is no cover. */
function loadLogo(): string {
	logo ??= `data:image/png;base64,${staticFile('logo-new.png').toString('base64')}`;
	return logo;
}

// satori cannot read variable fonts, so these are static instances.
function loadFonts(): Fonts {
	fonts ??= [
		{ name: 'ImpactLabel', data: staticFile('ImpactLabel-lVYZ.ttf'), weight: 700, style: 'normal' },
		{ name: 'Oswald', data: staticFile('Oswald-Medium.ttf'), weight: 500, style: 'normal' },
		{ name: 'Oswald', data: staticFile('Oswald-Bold.ttf'), weight: 700, style: 'normal' },
		{ name: 'SpecialElite', data: staticFile('SpecialElite.ttf'), weight: 400, style: 'normal' }
	];
	return fonts;
}

async function getJson(path: string): Promise<unknown> {
	try {
		const res = await fetch(`${getPayloadApiBaseUrl()}/${path}`, {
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

/** Poster billing: "Soar (Main Title Theme…)" → headline "Soar", subtitle "Main Title Theme…". */
function bill(name: string): { main: string; sub: string | null } {
	const match = name.match(/^(.+?)\s+(?:\((.+)\)|\[(.+)\]|[-–—]\s+(.+))$/);
	return match
		? { main: match[1], sub: match[2] ?? match[3] ?? match[4] ?? null }
		: { main: name, sub: null };
}

/** Largest uppercase Oswald Bold size that fits `width` in `lines` lines without breaking a word. */
function headlineSize(text: string, width: number, max: number, lines = 2): number {
	const PER_CHAR = 0.46; // rough uppercase advance, in em
	const upper = text.toUpperCase();
	const longest = Math.max(...upper.split(' ').map((word) => word.length));
	for (let size = max; size > 30; size -= 2) {
		const perLine = Math.floor(width / (size * PER_CHAR));
		if (longest <= perLine && Math.ceil(upper.length / perLine) <= lines) return size;
	}
	return 30;
}

function hashOf(text: string): number {
	let hash = 5381;
	for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
	return hash >>> 0;
}

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra = {}): El => ({
	type,
	props: { style, children, ...extra }
});
const img = (src: string, style: Record<string, unknown>): El =>
	h('img', style, undefined, { src, width: style.width, height: style.height });

/** The marquee's lamp, as on /music (MarqueeLights.svelte). */
function bulb(lit: boolean): El {
	return h('div', {
		width: 16,
		height: 16,
		borderRadius: 16,
		background:
			'radial-gradient(circle at 40% 35%, #fffdf2 0%, #ffe7a0 32%, #f0b443 68%, #a8701e 100%)',
		border: '2px solid #15120f',
		boxShadow: lit
			? '0 0 8px 3px rgba(255,200,95,0.6), 0 0 22px 8px rgba(255,170,60,0.22)'
			: 'none',
		opacity: lit ? 1 : 0.42
	});
}

/** Marquee bulbs round the edge, caught mid-chase (every third one dark), and the trim inside them. */
function marqueeLights(): El[] {
	const INSET = 12;
	const row = (side: 'top' | 'bottom', offset: number) =>
		h(
			'div',
			{
				position: 'absolute',
				left: INSET,
				right: INSET,
				[side]: INSET,
				display: 'flex',
				justifyContent: 'space-between'
			},
			Array.from({ length: 40 }, (_, i) => bulb((i + offset) % 3 !== 0))
		);
	const col = (side: 'left' | 'right', offset: number) =>
		h(
			'div',
			{
				position: 'absolute',
				top: INSET + 34,
				bottom: INSET + 34,
				[side]: INSET,
				display: 'flex',
				flexDirection: 'column',
				justifyContent: 'space-between'
			},
			Array.from({ length: 20 }, (_, i) => bulb((i + offset) % 3 !== 0))
		);
	return [
		row('top', 0),
		row('bottom', 1),
		col('left', 2),
		col('right', 0),
		h('div', {
			position: 'absolute',
			top: 44,
			left: 44,
			right: 44,
			bottom: 44,
			border: '1px solid rgba(240,180,67,0.28)',
			borderRadius: 2
		})
	];
}

function record(cover: string | null): El {
	const SIZE = 360;
	return h(
		'div',
		{
			position: 'absolute',
			left: 330,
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
			...[0.92, 0.8, 0.68, 0.56].map((r) =>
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
				? img(cover, { width: 130, height: 130, borderRadius: 130, objectFit: 'cover' })
				: h('div', { width: 130, height: 130, borderRadius: 130, background: RED })
		]
	);
}

function sleeve(cover: string | null): El {
	return h(
		'div',
		{
			position: 'absolute',
			left: 50,
			top: 115,
			display: 'flex',
			boxShadow: '10px 16px 34px rgba(0,0,0,0.6)'
		},
		cover
			? img(cover, { width: 400, height: 400, objectFit: 'cover' })
			: h(
					'div',
					{
						width: 400,
						height: 400,
						background: '#7a1f17',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center'
					},
					img(loadLogo(), { width: 320, objectFit: 'contain' })
				)
	);
}

/** Vertical stub barcode: bar widths come from the track, so every ticket differs. */
function barcode(seed: number): El {
	let x = seed;
	const bars: El[] = [];
	for (let i = 0; i < 34; i++) {
		x = (Math.imul(x, 1103515245) + 12345) >>> 0;
		bars.push(
			h('div', {
				height: 1 + (x % 4),
				width: 54,
				background: INK,
				marginBottom: 1 + ((x >> 3) % 3)
			})
		);
	}
	return h(
		'div',
		{ display: 'flex', flexDirection: 'column', height: 90, overflow: 'hidden' },
		bars
	);
}

function infoBox(label: string, value: string, last = false): El {
	return h(
		'div',
		{
			display: 'flex',
			flexDirection: 'column',
			flexGrow: 1,
			padding: '6px 12px',
			borderRight: last ? 'none' : `2px solid ${INK}`
		},
		[
			h(
				'div',
				{ fontFamily: 'Oswald', fontWeight: 500, fontSize: 12, letterSpacing: 3, color: MUTED },
				label
			),
			h(
				'div',
				{ fontFamily: 'Oswald', fontWeight: 700, fontSize: 24, color: INK, lineHeight: 1.1 },
				value
			)
		]
	);
}

type Stats = { total: string; since: string };

function billing(track: ListeningTrack | null, width: number): El[] {
	if (!track) {
		return [
			h(
				'div',
				{ fontFamily: 'Oswald', fontWeight: 700, fontSize: 62, lineHeight: 0.98, color: INK },
				'INTERMISSION'
			),
			h(
				'div',
				{ fontFamily: 'SpecialElite', fontSize: 20, color: MUTED, marginTop: 10 },
				'The deck is quiet. Back on soon.'
			)
		];
	}
	const { main, sub } = bill(track.name);
	const artist = truncate(track.artist, 30).toUpperCase();
	return [
		h(
			'div',
			{
				fontFamily: 'Oswald',
				fontWeight: 700,
				fontSize: headlineSize(main, width, 84),
				lineHeight: 0.98,
				color: INK
			},
			truncate(main, 40).toUpperCase()
		),
		sub
			? h(
					'div',
					{ fontFamily: 'SpecialElite', fontSize: 17, color: MUTED, marginTop: 4 },
					truncate(sub, 38)
				)
			: null,
		h(
			'div',
			{ fontFamily: 'SpecialElite', fontSize: 18, color: MUTED, marginTop: 12 },
			'with special guest'
		),
		h(
			'div',
			{
				fontFamily: 'Oswald',
				fontWeight: 700,
				fontSize: artist.length > 24 ? 26 : artist.length > 18 ? 32 : 40,
				color: RED,
				lineHeight: 1.05
			},
			artist
		),
		track.album
			? h(
					'div',
					{ fontFamily: 'SpecialElite', fontSize: 17, color: MUTED, marginTop: 6 },
					`on the “${truncate(track.album, 26)}” tour`
				)
			: null
	].filter((el): el is El => el !== null);
}

function stamp(track: ListeningTrack | null, isPlaying: boolean): El {
	const [title, line, ink] = isPlaying
		? ['NOW SPINNING', 'LIVE ON THE DECK', 'rgba(178,34,34,0.82)']
		: track
			? ['LAST SPUN', 'FROM THE ARCHIVE', 'rgba(60,72,110,0.8)']
			: ['BACK SOON', 'STAY TUNED', 'rgba(60,72,110,0.8)'];
	return h(
		'div',
		{
			position: 'absolute',
			right: 6,
			top: 34,
			display: 'flex',
			flexDirection: 'column',
			alignItems: 'center',
			border: `4px solid ${ink}`,
			borderRadius: 8,
			padding: '6px 14px',
			transform: 'rotate(-14deg)',
			color: ink,
			background: 'rgba(244,234,213,0.9)'
		},
		[
			h('div', { fontFamily: 'ImpactLabel', fontSize: 26, letterSpacing: 2 }, title),
			h('div', { fontFamily: 'Oswald', fontWeight: 500, fontSize: 13, letterSpacing: 4 }, line)
		]
	);
}

function ticket(track: ListeningTrack | RecentListen | null, isPlaying: boolean, stats: Stats): El {
	const W = 560;
	const H = 440;
	const STUB = 118;
	const BODY = W - STUB;
	const listenedAt = !isPlaying && track && 'listenedAt' in track ? track.listenedAt : null;
	const date = new Date((listenedAt ?? Date.now() / 1000) * 1000)
		.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TIME_ZONE })
		.toUpperCase();
	const seed = hashOf(`${track?.artist ?? ''}|${track?.name ?? ''}`);
	const notch = (side: 'left' | 'right') =>
		h('div', {
			position: 'absolute',
			top: H / 2 - 22,
			[side]: -22,
			width: 44,
			height: 44,
			borderRadius: 44,
			background: BAND
		});

	return h(
		'div',
		{
			position: 'absolute',
			// Clear of the marquee bulbs on the right edge.
			left: 582,
			top: 95,
			width: W,
			height: H,
			display: 'flex',
			background: PAPER,
			borderRadius: 6,
			transform: 'rotate(2.5deg)',
			boxShadow: '0 18px 40px rgba(0,0,0,0.6)',
			overflow: 'hidden'
		},
		[
			h(
				'div',
				{
					display: 'flex',
					flexDirection: 'column',
					width: BODY,
					height: H,
					borderRight: '3px dashed #b9a98a'
				},
				[
					h(
						'div',
						{
							display: 'flex',
							alignItems: 'center',
							background: RED,
							color: PAPER,
							padding: '12px 22px 12px 34px',
							fontFamily: 'Oswald',
							fontWeight: 700,
							fontSize: 17,
							letterSpacing: 4
						},
						'ITSMILLERTIME PRESENTS'
					),
					h(
						'div',
						{
							display: 'flex',
							flexDirection: 'column',
							flexGrow: 1,
							justifyContent: 'center',
							padding: '0 26px 0 34px'
						},
						billing(track, BODY - 70)
					),
					h('div', { display: 'flex', margin: '0 26px 22px 34px', border: `2px solid ${INK}` }, [
						infoBox(isPlaying ? 'TONIGHT' : 'DATE', date),
						infoBox('SINCE', stats.since),
						infoBox('PLAYS', stats.total, true)
					])
				]
			),
			h(
				'div',
				{
					width: STUB,
					height: H,
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					justifyContent: 'flex-end',
					padding: '0 0 18px'
				},
				[
					// Rotating doesn't change the layout box, so the margin makes room for it.
					h(
						'div',
						{
							display: 'flex',
							width: 170,
							height: 40,
							marginBottom: 100,
							alignItems: 'center',
							justifyContent: 'center',
							transform: 'rotate(-90deg)',
							fontFamily: 'Oswald',
							fontWeight: 700,
							fontSize: 28,
							letterSpacing: 6,
							color: INK
						},
						'ADMIT ONE'
					),
					barcode(seed),
					h(
						'div',
						{
							fontFamily: 'Oswald',
							fontWeight: 500,
							fontSize: 12,
							letterSpacing: 2,
							color: MUTED,
							marginTop: 8
						},
						`NO. ${String(seed % 1000000).padStart(6, '0')}`
					)
				]
			),
			notch('left'),
			notch('right'),
			stamp(track, isPlaying)
		]
	);
}

function card(
	track: ListeningTrack | RecentListen | null,
	isPlaying: boolean,
	cover: string | null,
	stats: Stats
): El {
	return h(
		'div',
		{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: BAND },
		[...marqueeLights(), record(cover), sleeve(cover), ticket(track, isPlaying, stats)]
	);
}

/**
 * Finished cards by what they show, so crawlers re-fetching the same card
 * (Discord, Slack and others each fetch separately) skip the cover download
 * and render. In-flight renders are shared too.
 */
const MAX_CACHED = 20;
const rendered = new Map<string, Promise<Buffer>>();

function cachedRender(key: string, render: () => Promise<Buffer>): Promise<Buffer> {
	const hit = rendered.get(key);
	if (hit) return hit;
	const pending = render();
	rendered.set(key, pending);
	// A failed render must not stick.
	pending.catch(() => rendered.delete(key));
	if (rendered.size > MAX_CACHED) {
		const oldest = rendered.keys().next().value;
		if (oldest !== undefined) rendered.delete(oldest);
	}
	return pending;
}

export const GET: RequestHandler = async () => {
	try {
		const [nowBody, recentBody] = await Promise.all([
			getJson(MA_NOW_PLAYING_PATH.slice(1)),
			getJson('listenbrainz/recent?count=1')
		]);
		const nowPlaying = isMaSnapshot(nowBody) ? fromMaSnapshot(nowBody) : null;
		const recent = recentBody as RecentResponse | null;
		const isPlaying = Boolean(nowPlaying?.isPlaying && nowPlaying.track);
		// The latest listen carries listenedAt, which the "last spun" date needs.
		const track = isPlaying
			? (nowPlaying?.track ?? null)
			: (recent?.listens?.[0] ?? nowPlaying?.track ?? null);

		const stats: Stats = {
			total:
				typeof recent?.totalListens === 'number'
					? new Intl.NumberFormat('en-US').format(recent.totalListens)
					: '—',
			since: recent?.firstListenAt
				? String(new Date(recent.firstListenAt * 1000).getUTCFullYear())
				: '—'
		};

		const day = new Date().toLocaleDateString('en-US', { timeZone: TIME_ZONE });
		const key = [isPlaying, track?.artist, track?.name, track?.image, stats.total, day].join('|');
		const jpeg = await cachedRender(key, async () => {
			const cover = await coverDataUri(track?.image ?? null);
			const svg = await satori(
				card(track, isPlaying, cover, stats) as Parameters<typeof satori>[0],
				{ width: WIDTH, height: HEIGHT, fonts: loadFonts() }
			);
			// JPEG is a fraction of the PNG's size, so crawlers fetch it well within their timeouts.
			return sharp(Buffer.from(svg)).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
		});

		return new Response(new Uint8Array(jpeg), {
			headers: {
				'Content-Type': 'image/jpeg',
				// The .jpg path lets Cloudflare cache this at the edge; the page's per-track
				// `v` param busts it, and a short TTL keeps a bare URL current.
				'Cache-Control': 'public, max-age=300, stale-while-revalidate=600'
			}
		});
	} catch (error) {
		console.error('Error generating music OG image:', error);
		return new Response('Error generating image', { status: 500 });
	}
};
