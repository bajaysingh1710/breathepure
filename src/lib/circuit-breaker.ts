/**
 * Circuit breaker for upstream HTTP providers: opens after consecutive
 * failures, fails fast during cooldown, and probes once cooldown elapses.
 */
import type { Clock } from './ports';

/** Circuit breaker state machine for protecting an upstream dependency. */
export interface CircuitBreaker {
  /** Current circuit state at this instant. */
  state(): 'closed' | 'open' | 'half-open';
  /** True when a request may proceed (closed or half-open). */
  allow(): boolean;
  /** Reset failure tracking after a successful upstream call. */
  recordSuccess(): void;
  /** Record an upstream failure and open the circuit at threshold. */
  recordFailure(): void;
}

/** Create a circuit breaker driven by `clock`. */
export function createCircuitBreaker(
  clock: Clock,
  threshold = 5,
  cooldownMs = 30_000,
): CircuitBreaker {
  let failures = 0;
  let openUntil = 0;

  const state = (): 'closed' | 'open' | 'half-open' => {
    if (failures < threshold) return 'closed';
    return clock.now().getTime() < openUntil ? 'open' : 'half-open';
  };

  return {
    state,
    allow: () => state() !== 'open',
    recordSuccess: () => {
      failures = 0;
      openUntil = 0;
    },
    recordFailure: () => {
      failures += 1;
      if (failures >= threshold) openUntil = clock.now().getTime() + cooldownMs;
    },
  };
}
