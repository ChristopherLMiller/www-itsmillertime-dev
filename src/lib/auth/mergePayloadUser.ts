import type { SessionShape } from './sessionShape';

/** Pull a user object out of Payload `/users/me` (shape varies by plugin version). */
export function extractPayloadMeUser(payloadMe: unknown): Record<string, unknown> | null {
	if (!payloadMe || typeof payloadMe !== 'object') return null;
	const body = payloadMe as Record<string, unknown>;

	if (body.user && typeof body.user === 'object' && body.user !== null) {
		return body.user as Record<string, unknown>;
	}

	// Some responses return the user document at the top level
	if (body.id != null || typeof body.email === 'string') {
		return body;
	}

	return null;
}

export function mergeSessionUser(
	sessionUser: Record<string, unknown>,
	payloadUser: Record<string, unknown> | null | undefined
): Record<string, unknown> {
	if (!payloadUser) return sessionUser;
	return { ...sessionUser, ...payloadUser };
}

async function readPayloadUser(response: Response | null): Promise<Record<string, unknown> | null> {
	if (!response?.ok) return null;
	try {
		return extractPayloadMeUser(await response.json());
	} catch {
		return null;
	}
}

export type MergedSession = {
	session: SessionShape;
	/**
	 * False when someone is signed in but Payload did not return their user. Roles and the NSFW
	 * preference live on the Payload user, so access checks on this session cannot be trusted.
	 */
	complete: boolean;
};

/**
 * Combine Better Auth `get-session` with Payload `/users/me`.
 * Payload fields (especially `role`) overwrite the session user when present.
 * Payload answers 200 with `user: null` when its own session lookup fails, so that retries too.
 */
export async function mergeAuthResponses(
	sessionResponse: Response | null,
	meResponse: Response | null,
	retryMe?: () => Promise<Response | null>
): Promise<MergedSession> {
	if (!sessionResponse?.ok) return { session: null, complete: false };

	let session: SessionShape;
	try {
		session = (await sessionResponse.json()) as SessionShape;
	} catch {
		return { session: null, complete: false };
	}
	if (!session?.user) return { session: session ?? null, complete: true };

	let payloadUser = await readPayloadUser(meResponse);
	if (!payloadUser && retryMe) {
		payloadUser = await readPayloadUser(await retryMe().catch(() => null));
	}
	session.user = mergeSessionUser(session.user, payloadUser);
	return { session, complete: payloadUser !== null };
}

export async function sessionFromAuthResponses(
	sessionResponse: Response | null,
	meResponse: Response | null,
	retryMe?: () => Promise<Response | null>
): Promise<SessionShape> {
	return (await mergeAuthResponses(sessionResponse, meResponse, retryMe)).session;
}
