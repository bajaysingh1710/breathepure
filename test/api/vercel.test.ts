/**
 * Tests for the Vercel serverless entrypoint in server/vercel.ts.
 */
import { expect, it } from 'vitest';
import { GET, POST } from '../../server/vercel';
import { LIMITS } from '../../src/config/limits';

it('serves /api/health via the Vercel GET handler', async () => {
  const res = await GET(new Request('https://breathepure.vercel.app/api/health'));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: 'ok', service: 'breathepure', limits: LIMITS });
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
});
