/**
 * Tests for the minimal Redis REST client configuration resolver.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { redisCommand, redisPipeline, resolveRedisConfig } from '../../src/lib/redis-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resolveRedisConfig', () => {
  it('returns undefined when url or token is missing', () => {
    expect(resolveRedisConfig({})).toBeUndefined();
    expect(resolveRedisConfig({ KV_REST_API_URL: 'https://kv.example.com' })).toBeUndefined();
  });

  it('prefers KV_REST_API_* and strips trailing slashes, or falls back to UPSTASH_REDIS_REST_*', () => {
    expect(
      resolveRedisConfig({
        KV_REST_API_URL: 'https://kv.example.com///',
        KV_REST_API_TOKEN: 'kv-tok',
      }),
    ).toEqual({ url: 'https://kv.example.com', token: 'kv-tok' });
    expect(
      resolveRedisConfig({
        UPSTASH_REDIS_REST_URL: 'https://upstash.example.com/',
        UPSTASH_REDIS_REST_TOKEN: 'up-tok',
      }),
    ).toEqual({ url: 'https://upstash.example.com', token: 'up-tok' });
  });
});

it('uses global fetch when no custom post transport is provided', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ result: 'PONG' }))
    .mockResolvedValueOnce(Response.json([{ result: 1 }]));
  vi.stubGlobal('fetch', fetchMock);
  const config = { url: 'https://kv.example.com', token: 'tok' };
  expect(await redisCommand(config, ['PING'])).toBe('PONG');
  expect(await redisPipeline(config, [['INCR', 'k']])).toEqual([{ result: 1 }]);
});
