/**
 * Tests for the requestId middleware: x-request-id header and fallback when called outside AsyncLocalStorage.
 */
import { Hono } from 'hono';
import { expect, it } from 'vitest';
import { recordingLogger } from '../support/fakes';
import { errorReply } from '../../src/middleware/error-handler';
import { withRequestId } from '../../src/middleware/request-id';

it('generates x-request-id on every request', async () => {
  const app = new Hono();
  app.use('*', withRequestId);
  app.get('/ping', (c) => c.text('pong'));
  const res = await app.fetch(new Request('https://x.test/ping'));
  expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
});

it('falls back to a fresh requestId in errorReply if middleware did not run', async () => {
  const app = new Hono();
  app.onError(errorReply(recordingLogger()));
  app.get('/boom', () => {
    throw new Error('boom');
  });
  const res = await app.fetch(new Request('https://x.test/boom'));
  expect(res.status).toBe(500);
  expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
});
