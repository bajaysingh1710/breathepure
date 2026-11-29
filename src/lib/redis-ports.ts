/**
 * Shared Redis REST Cache and RateLimiter adapters for multi-instance serverless
 * runtimes, with automatic fallback to bounded in-memory ports on failure.
 */
import type { Cache, Clock, HttpPost, Logger } from './ports';
import { type RedisConfig, redisCommand, redisPipeline } from './redis-client';

/** Options for Redis REST adapters. */
export interface RedisAdapterOptions {
  config: RedisConfig;
  clock: Clock;
  logger: Logger;
  post?: HttpPost;
}

/** Distributed Cache over Redis REST, falling back to `fallback` when Redis is unavailable. */
export function redisCache(opts: RedisAdapterOptions, fallback: Cache): Cache {
  return {
    async get(key) {
      try {
        const raw = await redisCommand(opts.config, ['GET', `bp:cache:${key}`], opts.post);
        if (typeof raw !== 'string') return await fallback.get(key);
        const parsed: unknown = JSON.parse(raw);
        return parsed;
      } catch (err: unknown) {
        opts.logger.warn('redis_cache_fallback', { op: 'get', reason: String(err) });
        return fallback.get(key);
      }
    },
    async put(key, value, ttlSeconds) {
      await fallback.put(key, value, ttlSeconds);
      try {
        await redisCommand(
          opts.config,
          ['SET', `bp:cache:${key}`, JSON.stringify(value), 'EX', Math.max(1, ttlSeconds)],
          opts.post,
        );
      } catch (err: unknown) {
        opts.logger.warn('redis_cache_fallback', { op: 'put', reason: String(err) });
      }
    },
  };
}

/** Distributed fixed-window RateLimiter over Redis REST, falling back to `fallback` on error. */
export function redisRateLimiter(
  opts: RedisAdapterOptions & { limit?: number; windowMs?: number },
  fallback: { allow(key: string): Promise<boolean> },
): { allow(key: string): Promise<boolean> } {
  const limit = opts.limit ?? 30;
  const windowMs = opts.windowMs ?? 60_000;
  return {
    async allow(key) {
      const redisKey = `bp:rl:${key}:${Math.floor(opts.clock.now().getTime() / windowMs)}`;
      try {
        const rows = await redisPipeline(
          opts.config,
          [
            ['INCR', redisKey],
            ['PEXPIRE', redisKey, windowMs, 'NX'],
          ],
          opts.post,
        );
        const count = Number(rows[0]?.result);
        if (!Number.isFinite(count)) throw new Error('invalid redis INCR result');
        return count <= limit;
      } catch (err: unknown) {
        opts.logger.warn('redis_ratelimit_fallback', { reason: String(err) });
        return fallback.allow(key);
      }
    },
  };
}
