/**
 * Bounded in-memory Cache and RateLimiter adapters with TTL/window expiry
 * driven by Clock. Used in local development and as a resilient fallback when
 * shared Redis storage is not configured or temporarily unreachable.
 */
import type { Cache, Clock } from './ports';

const DEFAULT_MAX_CACHE_ENTRIES = 1000;
const DEFAULT_MAX_LIMIT_ENTRIES = 5000;

function evictExpired<T extends { expiresAt: number }>(
  store: Map<string, T>,
  now: number,
  maxEntries: number,
): void {
  if (store.size < maxEntries) return;
  for (const [k, v] of store) {
    if (now >= v.expiresAt) store.delete(k);
  }
  for (const oldest of store.keys()) {
    if (store.size < maxEntries) break;
    store.delete(oldest);
  }
}

/** Bounded in-memory TTL cache for single-instance runtimes and fallbacks. */
export function memoryCacheWithTtl(clock: Clock, maxEntries = DEFAULT_MAX_CACHE_ENTRIES): Cache {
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
      const now = clock.now().getTime();
      if (!store.has(key)) evictExpired(store, now, maxEntries);
      store.set(key, { value, expiresAt: now + ttlSeconds * 1000 });
      return Promise.resolve();
    },
  };
}

/** Options for configuring the bounded in-memory rate limiter. */
export interface MemoryRateLimitOptions {
  limit?: number;
  windowMs?: number;
  maxEntries?: number;
}

/** Bounded fixed-window in-memory rate limiter per key. */
export function memoryRateLimiter(
  clock: Clock,
  limitOrOpts: number | MemoryRateLimitOptions = 30,
  windowMs = 60_000,
): { allow(key: string): Promise<boolean> } {
  const opts = typeof limitOrOpts === 'number' ? { limit: limitOrOpts, windowMs } : limitOrOpts;
  const limit = opts.limit ?? 30;
  const winMs = opts.windowMs ?? windowMs;
  const maxEntries = opts.maxEntries ?? DEFAULT_MAX_LIMIT_ENTRIES;
  const hits = new Map<string, { count: number; expiresAt: number }>();
  return {
    allow: async (key) => {
      const now = clock.now().getTime();
      const current = hits.get(key);
      if (!current || now >= current.expiresAt) {
        if (!current) evictExpired(hits, now, maxEntries);
        hits.set(key, { count: 1, expiresAt: now + winMs });
        return Promise.resolve(true);
      }
      if (current.count >= limit) return Promise.resolve(false);
      current.count += 1;
      return Promise.resolve(true);
    },
  };
}
