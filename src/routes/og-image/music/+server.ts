import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** The card moved to /og-image/music.jpg; links already shared or cached still resolve. */
export const GET: RequestHandler = ({ url }) => {
	redirect(301, `/og-image/music.jpg${url.search}`);
};
