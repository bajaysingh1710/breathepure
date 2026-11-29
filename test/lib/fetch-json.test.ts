/**
 * Tests for fetchJson: retries with exponential backoff + jitter on 429/5xx/network
 * errors, immediate failure on 4xx, circuit-breaker integration, and structured logging.
 */
import { expect, it } from 'vitest';
import { createCircuitBreaker } from '../../src/lib/circuit-breaker';
import { fetchJson } from '../../src/lib/fetch-json';
import { recordingLogger } from '../support/fakes';

const noSleep = async (): Promise<void> => undefined;

it('retries transient 503 and 429 responses with jittered backoff and succeeds', async () => {
  const delays: number[] = [];
  let calls = 0;
  const get = async (): Promise<Response> => {
    calls += 1;
    if (calls === 1) return new Response('busy', { status: 503 });
    if (calls === 2) return new Response('rate', { status: 429 });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const logger = recordingLogger();
  const data = await fetchJson(get, 'https://api.example.com/v1/air?lat=1', {
    timeoutMs: 100,
    maxAttempts: 3,
    baseDelayMs: 50,
    logger,
    sleep: async (ms) => {
      delays.push(ms);
    },
    random: () => 0.5,
  });
  expect(data).toEqual({ ok: true });
  expect(calls).toBe(3);
  expect(delays).toEqual([75, 125]);
  expect(logger.entries.map((e) => e.event)).toEqual(['upstream_retry', 'upstream_retry']);
});

it('fails immediately without retrying on non-retryable 400 errors', async () => {
  let calls = 0;
  const get = async (): Promise<Response> => {
    calls += 1;
    return new Response('bad', { status: 400 });
  };
  await expect(
    fetchJson(get, 'https://api.example.com/v1/air', {
      timeoutMs: 100,
      sleep: noSleep,
    }),
  ).rejects.toThrow('upstream answered 400');
  expect(calls).toBe(1);
});

it('defaults maxAttempts and accepts a numeric timeoutMs shorthand', async () => {
  const ok = async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 });
  expect(await fetchJson(ok, 'https://api.example.com/v1/air', { timeoutMs: 100 })).toEqual({
    ok: 1,
  });
  expect(await fetchJson(ok, 'https://api.example.com/v1/air', 100)).toEqual({ ok: 1 });
});

it('logs upstream_failed and trips the circuit breaker after maxAttempts', async () => {
  const logger = recordingLogger();
  const breaker = createCircuitBreaker({ now: () => new Date(0) }, 2, 10_000);
  const get = async (): Promise<Response> => {
    throw new Error('network down');
  };
  await expect(
    fetchJson(get, 'https://api.example.com/v1/air', {
      timeoutMs: 100,
      maxAttempts: 2,
      breaker,
      logger,
      sleep: noSleep,
    }),
  ).rejects.toThrow('network down');
  expect(breaker.state()).toBe('open');
  expect(logger.entries.map((e) => e.event)).toEqual(['upstream_retry', 'upstream_failed']);

  await expect(
    fetchJson(get, 'https://api.example.com/v1/air', { timeoutMs: 100, breaker, logger }),
  ).rejects.toThrow('upstream circuit open');
  expect(logger.entries.at(-1)?.event).toBe('upstream_circuit_open');
});
