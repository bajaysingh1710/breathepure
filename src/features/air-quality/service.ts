/**
 * The air-quality lookup: resolve the place someone typed, then read the air
 * there under an overall deadline (falling back to typical winter air if it
 * elapses). Presentation is ./view.ts.
 */
import { LOOKUP_DEADLINE_MS } from '../../config/runtime';
import { RequestError } from '../../lib/app-error';
import { systemClock } from '../../lib/clock';
import type { Clock } from '../../lib/ports';
import { withTimeout } from '../../lib/timeout';
import { typicalAir } from './providers/typical-air';
import { typicalGeocoder } from './providers/typical-geocoder';
import type { AirSources, LocatedAir } from './types';

interface LookupCtx {
  sources: AirSources;
  name: string;
  clock: Clock;
  started: number;
}

function notFoundError(): RequestError {
  return new RequestError(404, 'place_not_found', [
    {
      field: 'place',
      message: 'We could not find that place. Check the spelling or enter the nearest city.',
    },
  ]);
}

async function offlineFallback({ sources, name, clock, started }: LookupCtx): Promise<LocatedAir> {
  const place = await typicalGeocoder.find(name);
  if (!place) throw notFoundError();
  const air = await typicalAir(clock).read(place);
  sources.logger?.info('air_lookup_timing', {
    fallback: true,
    totalMs: clock.now().getTime() - started,
  });
  return { place, air };
}

async function readPrimary({ sources, name, clock, started }: LookupCtx): Promise<LocatedAir> {
  const t0 = clock.now().getTime();
  const place = await sources.geocoder.find(name);
  const geocodeMs = clock.now().getTime() - t0;
  if (!place) throw notFoundError();
  const t1 = clock.now().getTime();
  const air = await sources.air.read(place);
  const airMs = clock.now().getTime() - t1;
  sources.logger?.info('air_lookup_timing', {
    geocodeMs,
    airMs,
    fallback: false,
    totalMs: clock.now().getTime() - started,
  });
  return { place, air };
}

/** The place a name resolves to and its air; falls back to typical air if the overall deadline elapses. */
export async function lookupAir(
  sources: AirSources,
  name: string,
  deadlineMs = LOOKUP_DEADLINE_MS,
): Promise<LocatedAir> {
  const clock = sources.clock ?? systemClock;
  const ctx: LookupCtx = { sources, name, clock, started: clock.now().getTime() };
  try {
    return await withTimeout(() => readPrimary(ctx), deadlineMs);
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      sources.logger?.warn('air_lookup_deadline', { deadlineMs });
      return offlineFallback(ctx);
    }
    throw err;
  }
}
