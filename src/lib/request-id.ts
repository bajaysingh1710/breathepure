/**
 * Per-request correlation id storage using AsyncLocalStorage so every log line
 * and error response within a request shares the same requestId.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage<string>();

/** Run `fn` with `id` bound as the active requestId. */
export function runWithRequestId<T>(id: string, fn: () => T): T {
  return storage.run(id, fn);
}

/** The active requestId for the current async context, if any. */
export function currentRequestId(): string | undefined {
  return storage.getStore();
}
