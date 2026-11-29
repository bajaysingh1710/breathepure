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

it('evicts expired and oldest cache entries when maxEntries is reached', async () => {
  let now = 0;
  const cache = memoryCacheWithTtl({ now: () => new Date(now) }, 2);
  await cache.put('a', 1, 1);
  await cache.put('b', 2, 10);
  now = 1000; // 'a' is now expired
  await cache.put('c', 3, 10);
  expect(await cache.get('a')).toBeUndefined();
  expect(await cache.get('b')).toBe(2);
  // Now 'b' and 'c' are both live; inserting 'd' evicts oldest ('b')
  await cache.put('d', 4, 10);
  expect(await cache.get('b')).toBeUndefined();
  expect(await cache.get('c')).toBe(3);
  expect(await cache.get('d')).toBe(4);
});

it('evicts oldest rate-limit keys when maxEntries is reached', async () => {
  const limiter = memoryRateLimiter(
    { now: () => new Date(0) },
    { limit: 1, windowMs: 1000, maxEntries: 2 },
  );
  expect(await limiter.allow('ip1')).toBe(true);
  expect(await limiter.allow('ip2')).toBe(true);
  // Adding ip3 evicts ip1, so ip1 gets a fresh bucket afterwards
  expect(await limiter.allow('ip3')).toBe(true);
  expect(await limiter.allow('ip1')).toBe(true);
});

it('updates existing cache keys without evicting and supports empty options object', async () => {
  const cache = memoryCacheWithTtl({ now: () => new Date(0) }, 1);
  await cache.put('k', 1, 10);
  await cache.put('k', 2, 10);
  expect(await cache.get('k')).toBe(2);
  const limiter = memoryRateLimiter({ now: () => new Date(0) }, {});
  expect(await limiter.allow('ip')).toBe(true);
});
