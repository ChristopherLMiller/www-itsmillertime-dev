import { parseAuthSession } from '#lib/account/sessionView.ts';
import { parseProfileUser } from '#lib/account/profileUser.ts';
import { requireAccountSession } from '#lib/account/requireAccount.server.ts';
import { fetchShopLinkStatus } from '#lib/account/shopLink.server.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async (event) => {
	const session = await requireAccountSession(event);
	return {
		profileUser: parseProfileUser(session.user),
		shopLink: await fetchShopLinkStatus(event),
		currentSession: parseAuthSession(session.session)
	};
};
