/**
 * Integration tests for end-to-end resilience: timeouts, malformed payloads,
 * 429 rate limits, cache expiry, recovery after downtime, and AI failure.
 */
import { expect, it } from 'vitest';
import type { HttpGet } from '../../src/lib/ports';
import { FAMILY } from '../support/fixtures';
import { post } from '../support/http';
import { AIR_OK, bodyOf, GEO_OK, setupResilientApp } from '../support/resilience';

it('falls back to offline-fallback on upstream timeout or malformed payload', async () => {
  const hung: HttpGet = (url, sig) => {
    if (url.includes('geocoding')) return Promise.resolve(Response.json(GEO_OK));
    return new Promise((_, rej) => {
      sig.addEventListener('abort', () => {
        rej(new Error('timeout'));
      });
    });
  };
  const r1 = await bodyOf(await setupResilientApp(hung).app.fetch(post('/api/plan', FAMILY)));
  expect(r1.air?.status).toBe('offline-fallback');

  const bad: HttpGet = (url) =>
    Promise.resolve(Response.json(url.includes('geocoding') ? GEO_OK : { current: { pm2_5: -5 } }));
  const r2 = await bodyOf(await setupResilientApp(bad).app.fetch(post('/api/plan', FAMILY)));
  expect(r2.air?.status).toBe('offline-fallback');
});

it('retries 429 upstream, enforces API 429 limit, and falls back to rules on AI failure', async () => {
  let calls = 0;
  const get: HttpGet = (url) => {
    if (url.includes('geocoding')) return Promise.resolve(Response.json(GEO_OK));
    return Promise.resolve(
      ++calls === 1 ? new Response('429', { status: 429 }) : Response.json(AIR_OK),
    );
  };
  const { app } = setupResilientApp(get);
  expect((await bodyOf(await app.fetch(post('/api/plan', FAMILY)))).air?.status).toBe('live');
  expect((await bodyOf(await app.fetch(post('/api/assistant', FAMILY)))).source).toBe('rules');
  const limited = setupResilientApp(get, { allowRate: false }).app;
  expect((await limited.fetch(post('/api/plan', FAMILY))).status).toBe(429);
});

it('serves cached reading with age, reloads after cache expiry, and recovers after downtime', async () => {
  let now = 1_000_000;
  let down = false;
  const get: HttpGet = (url) =>
    url.includes('geocoding')
      ? Promise.resolve(Response.json(GEO_OK))
      : Promise.resolve(down ? new Response('503', { status: 503 }) : Response.json(AIR_OK));
  const { app, cache, breaker } = setupResilientApp(get, { now: () => now });

  expect((await bodyOf(await app.fetch(post('/api/plan', FAMILY)))).air?.status).toBe('live');
  now += 60_000;
  const cached = await bodyOf(await app.fetch(post('/api/plan', FAMILY)));
  expect(cached.air).toEqual({ status: 'cached', ageSeconds: 60 });

  cache.entries.clear();
  down = true;
  expect((await bodyOf(await app.fetch(post('/api/plan', FAMILY)))).air?.status).toBe(
    'offline-fallback',
  );
  expect(breaker.state()).toBe('open');

  down = false;
  now += 10_000;
  expect((await bodyOf(await app.fetch(post('/api/plan', FAMILY)))).air?.status).toBe('live');
  expect(breaker.state()).toBe('closed');
});
