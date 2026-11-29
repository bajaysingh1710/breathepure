/**
 * In-memory Cache and RateLimiter adapters with TTL/window expiry driven by
 * Clock, used by the Vercel serverless entrypoint (api/index.ts).
 */
import type { Cache, Clock } from './ports';

/** In-memory TTL cache for single-instance runtimes. */
export function memoryCacheWithTtl(clock: Clock): Cache {
  const store = new Map<string, { value: unknown; expiresAt: number }>();
  return {
    get: async (key) => {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (clock.now().getTime() >= entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return Promise.resolve(entry.value);
    },
    put: async (key, value, ttlSeconds) => {
      store.set(key, { value, expiresAt: clock.now().getTime() + ttlSeconds * 1000 });
      return Promise.resolve();
    },
  };
}

/** Fixed-window in-memory rate limiter per key. */
export function memoryRateLimiter(
  clock: Clock,
  limit = 30,
  windowMs = 60_000,
): { allow(key: string): Promise<boolean> } {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    allow: async (key) => {
      const now = clock.now().getTime();
      const current = hits.get(key);
      if (!current || now >= current.resetAt) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return Promise.resolve(true);
      }
      if (current.count >= limit) return Promise.resolve(false);
      current.count += 1;
      return Promise.resolve(true);
    },
  };
}
