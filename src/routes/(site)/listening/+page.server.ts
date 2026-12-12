import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** The listening page moved to /music; keep old links working. */
export const load: PageServerLoad = ({ url }) => {
	redirect(301, `/music${url.search}`);
};
