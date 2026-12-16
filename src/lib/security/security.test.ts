import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { withSecurityHeaders } from './headers.server';
import { clientKey, createRateLimiter } from './rateLimit.server';
import { guardRequest, isCrossSiteWrite } from './requestGuards.server';

const W = 'https://www.test';
const req = (path: string, headers: Record<string, string> = {}, method = 'POST') =>
	new Request(W + path, { method, headers });
const crossSite = (path: string, headers?: Record<string, string>, method?: string) =>
	isCrossSiteWrite(req(path, headers, method), new URL(W + path));

describe('isCrossSiteWrite', () => {
	it('blocks writes from other sites and allows our own', () => {
		expect(crossSite('/api/contact', { 'sec-fetch-site': 'cross-site' })).toBe(true);
		expect(crossSite('/api/contact', { 'sec-fetch-site': 'same-origin' })).toBe(false);
		expect(crossSite('/api/auth/callback', { 'sec-fetch-site': 'same-site' })).toBe(false);
		expect(crossSite('/', { 'sec-fetch-site': 'cross-site' }, 'GET')).toBe(false);
	});
	it('falls back to Origin for older browsers', () => {
		expect(crossSite('/api/x', { origin: 'https://evil.test' })).toBe(true);
		expect(crossSite('/api/x', { origin: 'null' })).toBe(true);
		expect(crossSite('/api/x', { origin: W })).toBe(false);
		expect(crossSite('/api/x')).toBe(false);
	});
	it('lets the share target through', () => {
		expect(crossSite('/api/share-target', { 'sec-fetch-site': 'cross-site' })).toBe(false);
	});
});

describe('rate limiting', () => {
	afterEach(() => vi.useRealTimers());

	it('limits each client until the window ends', () => {
		vi.useFakeTimers();
		const check = createRateLimiter({ limit: 2, windowMs: 10_000 });
		expect([check('a'), check('a'), check('a'), check('b')]).toEqual([0, 0, 10, 0]);
		vi.advanceTimersByTime(10_001);
		expect(check('a')).toBe(0);
	});

	it('counts the visitor, not the proxy, and an IPv6 /64 as one client', () => {
		const key = (ip?: string) =>
			clientKey({
				request: req('/', ip ? { 'cf-connecting-ip': ip } : {}),
				getClientAddress: () => '10.0.0.1'
			});
		expect(key()).toBe('10.0.0.1');
		expect(key('203.0.113.9')).toBe('203.0.113.9');
		expect(key('2001:db8:1:2:3:4:5:6')).toBe(key('2001:0db8:1:2::9'));
		expect(key('2001:db8:1:2::1')).not.toBe(key('2001:db8:1:3::1'));
	});

	it('shares one limit across every route to the forms', () => {
		const post = (path: string) =>
			guardRequest({
				request: req(path, { 'cf-connecting-ip': '198.51.100.7' }),
				url: new URL(W + path),
				getClientAddress: () => '10.0.0.1'
			} as unknown as RequestEvent);
		for (let i = 0; i < 5; i++) expect(post('/api/contact')).toBeNull();
		expect(post('/api/contact-form')?.status).toBe(429);
		expect(post('/api/cart/add')).toBeNull();
	});
});

describe('withSecurityHeaders', () => {
	it('adds headers without replacing the ones a route set', () => {
		const res = withSecurityHeaders(
			new Response('x', { headers: { 'referrer-policy': 'no-referrer' } })
		);
		expect(res.headers.get('referrer-policy')).toBe('no-referrer');
		expect(res.headers.get('x-content-type-options')).toBe('nosniff');
	});
	it('copies responses with read-only headers', () => {
		const res = withSecurityHeaders(Response.redirect('https://www.test/', 302));
		expect(res.status).toBe(302);
		expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
	});
});
