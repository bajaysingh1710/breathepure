/**
 * Tests for the error handler: unexpected faults are logged with name/message/stack
 * and answered generically alongside a matching requestId and x-request-id header.
 */
import { expect, it } from 'vitest';
import { brokenGenerator } from '../support/assistant-fakes';
import { recordingLogger } from '../support/fakes';
import { FAMILY } from '../support/fixtures';
import { appWith, post } from '../support/http';

it('answers 500 without detail when something unexpected breaks, and logs it with requestId', async () => {
  const logger = recordingLogger();
  const res = await appWith({ generator: brokenGenerator, logger }).fetch(
    post('/api/assistant', FAMILY),
  );
  expect(res.status).toBe(500);
  const headerId = res.headers.get('x-request-id');
  expect(headerId).toMatch(/^[0-9a-f-]{36}$/);
  const body = await res.json<{ error: string; code: string; requestId: string }>();
  expect(body).toEqual({
    error: 'Something went wrong. Please try again.',
    code: 'internal',
    requestId: headerId,
  });
  expect(JSON.stringify(body)).not.toContain('model down');
  const entry = logger.entries.find((e) => e.event === 'unhandled_error');
  expect(entry?.detail).toMatchObject({
    requestId: headerId,
    name: 'Error',
    message: 'model down',
  });
  expect(String(entry?.detail['stack']).split('\n').length).toBeLessThanOrEqual(10);
});

it('handles stackless Errors cleanly', async () => {
  const logger = recordingLogger();
  const noStack = Object.assign(new Error('no stack'), { stack: undefined });
  const app = appWith({ generator: { generate: () => Promise.reject(noStack) }, logger });
  expect((await app.fetch(post('/api/assistant', FAMILY))).status).toBe(500);
  const entry = logger.entries.find((e) => e.event === 'unhandled_error');
  expect(entry?.detail['stack']).toBeUndefined();
});
