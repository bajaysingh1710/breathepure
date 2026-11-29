/**
 * Turns anything thrown while handling a request into a reply: a refusal as
 * the page expects it, anything else logged with name/message/stack and
 * answered without detail alongside a matching x-request-id.
 */
import type { ErrorHandler } from 'hono';
import { RequestError } from '../lib/app-error';
import type { Logger } from '../lib/ports';
import { currentRequestId } from '../lib/request-id';

function errorDetails(err: Error): { name: string; message: string; stack?: string } {
  const stack = err.stack ? err.stack.split('\n').slice(0, 10).join('\n') : undefined;
  return { name: err.name, message: err.message, ...(stack ? { stack } : {}) };
}

/** The application's error handler, reporting unexpected faults to `logger`. */
export const errorReply =
  (logger: Logger): ErrorHandler =>
  (err, c) => {
    const requestId = currentRequestId() ?? crypto.randomUUID();
    c.header('x-request-id', requestId);
    if (err instanceof RequestError) {
      return c.json(
        { error: err.message, code: err.code, issues: err.issues, requestId },
        err.status,
      );
    }
    logger.warn('unhandled_error', { requestId, ...errorDetails(err) });
    return c.json(
      { error: 'Something went wrong. Please try again.', code: 'internal', requestId },
      500,
    );
  };
