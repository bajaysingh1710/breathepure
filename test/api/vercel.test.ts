/**
 * Tests for the Vercel serverless entrypoint in server/vercel.ts.
 */
import { expect, it } from 'vitest';
import { GET, HEAD, OPTIONS, POST } from '../../server/vercel';
import { LIMITS } from '../../src/config/limits';

it('serves /api/health via the Vercel GET handler with security headers', async () => {
  const res = await GET(new Request('https://breathepure.vercel.app/api/health'));
  expect(res.status).toBe(200);
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  expect(res.headers.get('x-request-id')).toBeTruthy();
  expect(await res.json()).toEqual({ status: 'ok', service: 'breathepure', limits: LIMITS });
});

it('serves HEAD /api/health with 200 and an empty body', async () => {
  const res = await HEAD(
    new Request('https://breathepure.vercel.app/api/health', { method: 'HEAD' }),
  );
  expect(res.status).toBe(200);
  expect(await res.text()).toBe('');
});

it('answers OPTIONS /api/plan with 204 Allow and no permissive CORS headers', async () => {
  const res = await OPTIONS(
    new Request('https://breathepure.vercel.app/api/plan', { method: 'OPTIONS' }),
  );
  expect(res.status).toBe(204);
  expect(res.headers.get('allow')).toBe('GET, POST, HEAD, OPTIONS');
  expect(res.headers.get('access-control-allow-origin')).toBeNull();
});

it('returns JSON 404 for unknown /api/* routes', async () => {
  const res = await GET(new Request('https://breathepure.vercel.app/api/missing'));
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: 'Not found', code: 'not_found' });
});

it('rejects invalid /api/plan requests via the Vercel POST handler', async () => {
  const res = await POST(
    new Request('https://breathepure.vercel.app/api/plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }),
  );
  expect(res.status).toBe(400);
  const body: unknown = await res.json();
  expect(body).toHaveProperty('code', 'invalid_input');
  expect(body).toHaveProperty('requestId');
});
