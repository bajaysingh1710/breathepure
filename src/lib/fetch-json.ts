/**
 * Resilient JSON GET against an upstream API: per-attempt timeout, retries with
 * exponential backoff and jitter, circuit-breaker integration, and structured
 * failure logging. Used by features/air-quality/providers/.
 */
import { UPSTREAM_MAX_ATTEMPTS, UPSTREAM_RETRY_BASE_MS } from '../config/runtime';
import type { CircuitBreaker } from './circuit-breaker';
import type { HttpGet, Logger } from './ports';
import { withTimeout } from './timeout';

/** Options controlling timeout, retries, circuit breaking, and logging. */
export interface FetchJsonOptions {
  timeoutMs: number;
  maxAttempts?: number;
  baseDelayMs?: number;
  breaker?: CircuitBreaker;
  logger?: Logger;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

class NonRetryableError extends Error {}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const safeTarget = (rawUrl: string): string => {
  const parsed = new URL(rawUrl);
  return `${parsed.origin}${parsed.pathname}`;
};

const isRetryableStatus = (status: number): boolean => status === 429 || status >= 500;

async function attemptOnce(get: HttpGet, url: string, timeoutMs: number): Promise<unknown> {
  const res = await withTimeout((signal) => get(url, signal), timeoutMs);
  if (res.ok) return res.json();
  const err = new Error(`upstream answered ${res.status}`);
  if (isRetryableStatus(res.status)) throw err;
  throw new NonRetryableError(err.message);
}

function backoffDelay(attempt: number, baseMs: number, random: () => number): number {
  return baseMs * 2 ** (attempt - 1) + Math.floor(random() * baseMs);
}

/** A successful reply's JSON, with retries, jittered backoff, and circuit breaking. */
export async function fetchJson(
  get: HttpGet,
  url: string,
  timeoutOrOptions: number | FetchJsonOptions,
): Promise<unknown> {
  const opts =
    typeof timeoutOrOptions === 'number' ? { timeoutMs: timeoutOrOptions } : timeoutOrOptions;
  const maxAttempts = opts.maxAttempts ?? UPSTREAM_MAX_ATTEMPTS;
  const target = safeTarget(url);
  if (opts.breaker && !opts.breaker.allow()) {
    opts.logger?.warn('upstream_circuit_open', { target });
    throw new Error('upstream circuit open');
  }
  return runWithRetries(get, url, { ...opts, maxAttempts, target });
}

interface ResolvedOptions extends FetchJsonOptions {
  maxAttempts: number;
  target: string;
}

async function onRetryableFailure(
  err: unknown,
  attempt: number,
  opts: ResolvedOptions,
): Promise<void> {
  opts.breaker?.recordFailure();
  const reason = String(err);
  if (attempt >= opts.maxAttempts) {
    opts.logger?.warn('upstream_failed', { target: opts.target, attempts: attempt, reason });
    throw err;
  }
  opts.logger?.warn('upstream_retry', { target: opts.target, attempt, reason });
  const sleep = opts.sleep ?? defaultSleep;
  const random = opts.random ?? Math.random;
  const baseMs = opts.baseDelayMs ?? UPSTREAM_RETRY_BASE_MS;
  await sleep(backoffDelay(attempt, baseMs, random));
}

async function runWithRetries(get: HttpGet, url: string, opts: ResolvedOptions): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const data = await attemptOnce(get, url, opts.timeoutMs);
      opts.breaker?.recordSuccess();
      return data;
    } catch (err: unknown) {
      if (err instanceof NonRetryableError) throw err;
      await onRetryableFailure(err, attempt, opts);
    }
  }
}
