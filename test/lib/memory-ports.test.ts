/**
 * Tests for in-memory Cache and RateLimiter adapters with TTL and window expiry.
 */
import { expect, it } from 'vitest';
import { memoryCacheWithTtl, memoryRateLimiter } from '../../src/lib/memory-ports';

it('stores values until TTL expires and returns undefined afterwards', async () => {
  let now = 1000;
  const cache = memoryCacheWithTtl({ now: () => new Date(now) });
  expect(await cache.get('missing')).toBeUndefined();
  await cache.put('k', { ok: true }, 10);
  expect(await cache.get('k')).toEqual({ ok: true });
  now += 10_000;
  expect(await cache.get('k')).toBeUndefined();
});

it('limits requests within a window and resets when the window elapses', async () => {
  let now = 0;
  const limiter = memoryRateLimiter({ now: () => new Date(now) }, 2, 1000);
  expect(await limiter.allow('ip1')).toBe(true);
  expect(await limiter.allow('ip1')).toBe(true);
  expect(await limiter.allow('ip1')).toBe(false);
  now += 1000;
  expect(await limiter.allow('ip1')).toBe(true);
});

it('uses default limit and window when omitted', async () => {
  const limiter = memoryRateLimiter({ now: () => new Date(0) });
  expect(await limiter.allow('ip2')).toBe(true);
});
