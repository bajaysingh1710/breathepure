/**
 * Tests for the application shell in src/app.ts: health, unknown API paths and
 * static assets. Feature routes are tested beside their features.
 */
import { expect, it } from 'vitest';
import { LIMITS } from '../src/config/limits';
import { brokenAir, emptyGeocoder } from './support/fakes';
import { appWith } from './support/http';

it('reports liveness and the public limits', async () => {
  const res = await appWith().fetch(new Request('https://clean.test/api/health'));
  expect(await res.json()).toEqual({ status: 'ok', service: 'breathepure', limits: LIMITS });
});

it('answers 404 as JSON for unknown API paths and methods', async () => {
  expect((await appWith().fetch(new Request('https://clean.test/api/nope'))).status).toBe(404);
  expect((await appWith().fetch(new Request('https://clean.test/api/plan'))).status).toBe(404);
});

it('serves the static app for any other path', async () => {
  const res = await appWith().fetch(new Request('https://clean.test/'));
  expect(await res.text()).toBe('<!doctype html>');
});

it('runs deep health diagnostics for /api/health?deep=1', async () => {
  const ok = await appWith().fetch(new Request('https://clean.test/api/health?deep=1'));
  expect(ok.status).toBe(200);
  const body = await ok.json<{
    status: string;
    checks: { geocode: { ok: boolean }; air: { ok: boolean } };
  }>();
  expect(body.status).toBe('ok');
  expect(body.checks.geocode.ok).toBe(true);
  expect(body.checks.air.ok).toBe(true);

  const miss = await appWith({ geocoder: emptyGeocoder }).fetch(
    new Request('https://clean.test/api/health?deep=1'),
  );
  expect(miss.status).toBe(503);

  const fail = await appWith({ air: brokenAir }).fetch(
    new Request('https://clean.test/api/health?deep=1'),
  );
  expect(fail.status).toBe(503);
});
