import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedForAnonymous, clearPublicCache, setPublicCacheLive } from './publicCache.server';

const signedIn = {
	request: new Request('https://x.test', { headers: { cookie: 'better-auth.session_token=a' } }),
	includeDrafts: true
};
const anonymous = { request: new Request('https://x.test'), includeDrafts: true };

describe('cachedForAnonymous', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		setPublicCacheLive(false);
		clearPublicCache();
	});
	afterEach(() => vi.useRealTimers());

	it('reuses the result for signed-out visitors and passes none of their options on', async () => {
		const load = vi.fn(async (_options: object) => 'public');
		await cachedForAnonymous('k', anonymous, load);
		await cachedForAnonymous('k', anonymous, load);
		expect(load).toHaveBeenCalledTimes(1);
		expect(load).toHaveBeenCalledWith({});
	});

	it('never stores or serves cached results for signed-in visitors', async () => {
		const load = vi.fn(async (options: object) => ('request' in options ? 'private' : 'public'));
		expect(await cachedForAnonymous('k', signedIn, load)).toBe('private');
		expect(await cachedForAnonymous('k', anonymous, load)).toBe('public');
		expect(await cachedForAnonymous('k', signedIn, load)).toBe('private');
		expect(load).toHaveBeenCalledTimes(3);
	});

	it('does not cache missing documents or errors', async () => {
		const load = vi
			.fn<() => Promise<string | null>>()
			.mockResolvedValueOnce(null)
			.mockRejectedValueOnce(new Error('down'))
			.mockResolvedValueOnce('ok');
		expect(await cachedForAnonymous('k', {}, load)).toBeNull();
		await expect(cachedForAnonymous('k', {}, load)).rejects.toThrow('down');
		expect(await cachedForAnonymous('k', {}, load)).toBe('ok');
	});

	it('drops a result that was loading while content changed', async () => {
		let finish = (_value: string) => {};
		const slow = cachedForAnonymous('k', {}, () => new Promise<string>((r) => (finish = r)));
		clearPublicCache();
		finish('old');
		expect(await slow).toBe('old');
		expect(await cachedForAnonymous('k', {}, async () => 'new')).toBe('new');
	});

	it('keeps entries longer while the event stream is connected', async () => {
		const load = vi.fn(async () => 'v');
		setPublicCacheLive(true);
		await cachedForAnonymous('k', {}, load);
		vi.advanceTimersByTime(2 * 60_000);
		await cachedForAnonymous('k', {}, load);
		expect(load).toHaveBeenCalledTimes(1);
		setPublicCacheLive(false);
		await cachedForAnonymous('k', {}, load);
		expect(load).toHaveBeenCalledTimes(2);
	});

	it('evicts the least recently used entry', async () => {
		const load = vi.fn(async () => 'v');
		for (let i = 0; i <= 100; i++) await cachedForAnonymous(`k${i}`, {}, load);
		load.mockClear();
		await cachedForAnonymous('k100', {}, load);
		expect(load).not.toHaveBeenCalled();
		await cachedForAnonymous('k0', {}, load);
		expect(load).toHaveBeenCalledTimes(1);
	});
});
