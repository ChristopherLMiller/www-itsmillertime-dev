import { describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { loadSessionFromEvent, resolveSession } from './resolveSession.server';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const betterAuthUser = { user: { id: 1, role: 'admin' } };
const payloadUser = { user: { id: 1, role: ['admin'] } };

function cms(session: () => Response, me: () => Response) {
	return vi.fn(async (input: RequestInfo | URL) =>
		String(input).includes('get-session') ? session() : me()
	) as unknown as typeof fetch;
}
function requestWith(token: string) {
	return new Request('https://www.test/', {
		headers: { cookie: `better-auth.session_token=${token}` }
	});
}

describe('resolveSession', () => {
	it('is authenticated when both lookups succeed', async () => {
		const fetchFn = cms(
			() => json(betterAuthUser),
			() => json(payloadUser)
		);
		const result = await resolveSession(fetchFn, requestWith('a'));
		expect(result.status).toBe('authenticated');
		expect(result.session?.user?.role).toEqual(['admin']);
	});

	it('is partial when Payload answers 200 without a user', async () => {
		const fetchFn = cms(
			() => json(betterAuthUser),
			() => json({ user: null })
		);
		expect((await resolveSession(fetchFn, requestWith('a'))).status).toBe('partial');
	});

	it('separates signed out from a CMS failure', async () => {
		const me = () => json({ user: null });
		const signedOut = await resolveSession(
			cms(() => json(null), me),
			requestWith('a')
		);
		expect(signedOut.status).toBe('unauthenticated');
		const down = await resolveSession(
			cms(() => json({}, 500), me),
			requestWith('a')
		);
		expect(down.status).toBe('unavailable');
	});
});

describe('loadSessionFromEvent', () => {
	const eventWith = (fetchFn: typeof fetch, token: string) =>
		({ locals: {}, fetch: fetchFn, request: requestWith(token) }) as unknown as RequestEvent;

	it('flags an incomplete session and looks it up again on the next request', async () => {
		let healthy = false;
		const fetchFn = cms(
			() => json(betterAuthUser),
			() => json(healthy ? payloadUser : { user: null })
		);
		const first = eventWith(fetchFn, 'flaky');
		await loadSessionFromEvent(first);
		expect(first.locals.sessionUncertain).toBe(true);

		healthy = true;
		const second = eventWith(fetchFn, 'flaky');
		const session = await loadSessionFromEvent(second);
		expect(second.locals.sessionUncertain).toBe(false);
		expect(session?.user?.role).toEqual(['admin']);
	});

	it('caches a confirmed session', async () => {
		const fetchFn = cms(
			() => json(betterAuthUser),
			() => json(payloadUser)
		);
		await loadSessionFromEvent(eventWith(fetchFn, 'ok'));
		await loadSessionFromEvent(eventWith(fetchFn, 'ok'));
		expect(fetchFn).toHaveBeenCalledTimes(2);
	});
});
