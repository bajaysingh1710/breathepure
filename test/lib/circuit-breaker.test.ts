/**
 * Tests for the circuit breaker: closed -> open at threshold, fast-fail during
 * cooldown, half-open probe after cooldown, and reset on success.
 */
import { expect, it } from 'vitest';
import { createCircuitBreaker } from '../../src/lib/circuit-breaker';

it('opens at threshold, fails fast during cooldown, and recovers on probe success', () => {
  let now = 1000;
  const clock = { now: () => new Date(now) };
  const breaker = createCircuitBreaker(clock, 2, 5000);

  expect(breaker.state()).toBe('closed');
  expect(breaker.allow()).toBe(true);

  breaker.recordFailure();
  expect(breaker.state()).toBe('closed');

  breaker.recordFailure();
  expect(breaker.state()).toBe('open');
  expect(breaker.allow()).toBe(false);

  now += 5000;
  expect(breaker.state()).toBe('half-open');
  expect(breaker.allow()).toBe(true);

  breaker.recordSuccess();
  expect(breaker.state()).toBe('closed');
  expect(breaker.allow()).toBe(true);
});

it('uses default threshold and cooldown when omitted', () => {
  const breaker = createCircuitBreaker({ now: () => new Date(0) });
  for (let i = 0; i < 4; i++) breaker.recordFailure();
  expect(breaker.state()).toBe('closed');
  breaker.recordFailure();
  expect(breaker.state()).toBe('open');
});

it('re-opens if the half-open probe fails', () => {
  let now = 0;
  const breaker = createCircuitBreaker({ now: () => new Date(now) }, 1, 1000);
  breaker.recordFailure();
  expect(breaker.state()).toBe('open');
  now += 1000;
  expect(breaker.state()).toBe('half-open');
  breaker.recordFailure();
  expect(breaker.state()).toBe('open');
});
