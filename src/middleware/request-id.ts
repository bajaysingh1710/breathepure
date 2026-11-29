/**
 * Middleware that assigns a fresh UUID requestId to every request, binds it to
 * AsyncLocalStorage for logging, and echoes it in the x-request-id header.
 */
import type { MiddlewareHandler } from 'hono';
import { runWithRequestId } from '../lib/request-id';

/** Attach a per-request UUID and expose it via x-request-id. */
export const withRequestId: MiddlewareHandler = async (c, next) => {
  const id = crypto.randomUUID();
  c.header('x-request-id', id);
  await runWithRequestId(id, next);
};
