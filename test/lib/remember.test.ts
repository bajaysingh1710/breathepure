/**
 * Tests for read-through caching: load once, reload on a stale shape.
 */
import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createDeduper, remember } from '../../src/lib/remember';
import { memoryCache } from '../support/fakes';

const entry = { key: 'k', ttlSeconds: 30, schema: z.number() };

it('loads once, then serves the cached value', async () => {
  const cache = memoryCache();
  const load = vi.fn(async () => 7);
  expect(await remember(cache, entry, load)).toBe(7);
  expect(await remember(cache, entry, load)).toBe(7);
  expect(load).toHaveBeenCalledTimes(1);
  expect(cache.ttls.get('k')).toBe(30);
});

it('reloads when the cached value no longer matches the schema', async () => {
  const cache = memoryCache();
  cache.entries.set('k', 'seven');
  expect(await remember(cache, entry, async () => 8)).toBe(8);
});

it('deduplicates concurrent in-flight loads for the same key', async () => {
  const dedupe = createDeduper<number>();
  let calls = 0;
  const load = async (): Promise<number> => {
    calls += 1;
    await Promise.resolve();
    return 42;
  };
  const [a, b] = await Promise.all([dedupe('same', load), dedupe('same', load)]);
  expect(a).toBe(42);
  expect(b).toBe(42);
  expect(calls).toBe(1);
});
