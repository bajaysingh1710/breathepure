/**
 * Deep health diagnostic for /api/health?deep=1: probes the geocoder and air
 * provider for "Delhi" under a 5-second budget and reports status and duration.
 */
import { systemClock } from '../../lib/clock';
import { withTimeout } from '../../lib/timeout';
import type { AirSources } from './types';

const DEEP_BUDGET_MS = 5000;

interface StepCheck {
  ok: boolean;
  durationMs: number;
  status?: string;
}

async function probeSteps({ geocoder, air }: AirSources, started: number) {
  const place = await geocoder.find('Delhi');
  const geoMs = systemClock.now().getTime() - started;
  if (!place) {
    return {
      ok: false,
      checks: { geocode: { ok: false, durationMs: geoMs }, air: { ok: false, durationMs: 0 } },
    };
  }
  const airStart = systemClock.now().getTime();
  const report = await air.read(place);
  const airMs = systemClock.now().getTime() - airStart;
  return {
    ok: true,
    checks: {
      geocode: { ok: true, durationMs: geoMs },
      air: { ok: true, durationMs: airMs, status: report.status },
    },
  };
}

/** Probe geocoder and air lookup for "Delhi" under a 5s budget. */
export async function deepHealthCheck(sources: AirSources): Promise<{
  ok: boolean;
  checks: { geocode: StepCheck; air: StepCheck };
}> {
  const started = systemClock.now().getTime();
  try {
    return await withTimeout(() => probeSteps(sources, started), DEEP_BUDGET_MS);
  } catch {
    const durationMs = systemClock.now().getTime() - started;
    return {
      ok: false,
      checks: { geocode: { ok: false, durationMs }, air: { ok: false, durationMs: 0 } },
    };
  }
}
