import { canAccessAdmin } from '#lib/auth/requireAdmin.server.ts';
import { hrefWithCallback } from '#lib/auth/returnTo.ts';
import { error, redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ parent, url }) => {
	const { session } = await parent();
	if (canAccessAdmin(session?.user)) {
		return {};
	}
	if (!session?.user) {
		redirect(302, hrefWithCallback('/account/login', `${url.pathname}${url.search}`));
	}
	error(403, 'Forbidden');
};
