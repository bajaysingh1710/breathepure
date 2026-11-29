/**
 * Tests for AsyncLocalStorage requestId propagation.
 */
import { expect, it, vi } from 'vitest';
import { consoleLogger } from '../../src/lib/logger';
import { currentRequestId, runWithRequestId } from '../../src/lib/request-id';

it('binds requestId for the duration of runWithRequestId and attaches it to consoleLogger', async () => {
  expect(currentRequestId()).toBeUndefined();
  const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
  await runWithRequestId('req-abc', async () => {
    await Promise.resolve();
    expect(currentRequestId()).toBe('req-abc');
    consoleLogger.info('test_event', { ok: true });
  });
  expect(currentRequestId()).toBeUndefined();
  expect(info).toHaveBeenCalledWith({ event: 'test_event', requestId: 'req-abc', ok: true });
  info.mockRestore();
});
