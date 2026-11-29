/**
 * Tests for Redis REST Cache and RateLimiter adapters and their in-memory fallback.
 */
import { expect, it, vi } from 'vitest';
import { memoryCacheWithTtl, memoryRateLimiter } from '../../src/lib/memory-ports';
import type { Logger } from '../../src/lib/ports';
import { redisCache, redisRateLimiter } from '../../src/lib/redis-ports';

const silentLogger: Logger = { info: vi.fn(), warn: vi.fn() };
const fixedClock = { now: () => new Date(1_000_000) };
const config = { url: 'https://kv.example.com', token: 'tok' };

it('reads and writes via Redis REST and falls back to memory on miss', async () => {
  const store = new Map<string, string>();
  const post = vi.fn(async (_url: string, init: RequestInit) => {
    const raw = typeof init.body === 'string' ? init.body : '[]';
    const cmd: unknown = JSON.parse(raw);
    if (Array.isArray(cmd) && cmd[0] === 'GET') {
      return Promise.resolve(Response.json({ result: store.get(String(cmd[1])) ?? null }));
    }
    if (Array.isArray(cmd)) store.set(String(cmd[1]), String(cmd[2]));
    return Promise.resolve(Response.json({ result: 'OK' }));
  });
  const cache = redisCache(
    { config, clock: fixedClock, logger: silentLogger, post },
    memoryCacheWithTtl(fixedClock),
  );
  expect(await cache.get('missing')).toBeUndefined();
  await cache.put('k1', { aqi: 42 }, 60);
  expect(await cache.get('k1')).toEqual({ aqi: 42 });
});

it('falls back to in-memory cache when Redis fails or returns an error', async () => {
  const fallback = memoryCacheWithTtl(fixedClock);
  const post = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ result: 'OK' }))
    .mockResolvedValueOnce(new Response('bad', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ error: 'ERR auth' }));
  const cache = redisCache({ config, clock: fixedClock, logger: silentLogger, post }, fallback);
  await cache.put('k2', { ok: true }, 60);
  expect(await cache.get('k2')).toEqual({ ok: true });
  await cache.put('k3', { ok: 3 }, 60);
  expect(await fallback.get('k3')).toEqual({ ok: 3 });
});

it('enforces shared limits via Redis pipeline', async () => {
  let count = 0;
  const post = vi.fn(async () => {
    count += 1;
    return Promise.resolve(Response.json([{ result: count }, { result: 1 }]));
  });
  const limiter = redisRateLimiter(
    { config, clock: fixedClock, logger: silentLogger, post, limit: 2, windowMs: 60_000 },
    memoryRateLimiter(fixedClock, 2, 60_000),
  );
  expect(await limiter.allow('1.2.3.4')).toBe(true);
  expect(await limiter.allow('1.2.3.4')).toBe(true);
  expect(await limiter.allow('1.2.3.4')).toBe(false);
});

it('falls back to local rate limiter when Redis pipeline fails or returns invalid data', async () => {
  const post = vi
    .fn()
    .mockResolvedValueOnce(new Response('err', { status: 500 }))
    .mockResolvedValueOnce(Response.json([{ result: 'not-a-number' }]));
  const limiter = redisRateLimiter(
    { config, clock: fixedClock, logger: silentLogger, post },
    memoryRateLimiter(fixedClock, 1, 60_000),
  );
  expect(await limiter.allow('1.2.3.4')).toBe(true);
  expect(await limiter.allow('1.2.3.4')).toBe(false);
});
