/**
 * Caching decorators for the air-quality ports. Each wraps the port it
 * implements, so it stacks with ./fallback.ts in any order and callers never
 * know which layer answered. Lifetimes are in config/runtime.ts.
 */
import * as z from 'zod';
import { AIR_TTL_SECONDS, PLACE_TTL_SECONDS } from '../../../config/runtime';
import { systemClock } from '../../../lib/clock';
import type { Cache, Clock } from '../../../lib/ports';
import { createDeduper, remember } from '../../../lib/remember';
import { airReportSchema, placeSchema } from '../schemas';
import type { AirQualityProvider, AirReport, Geocoder, Place } from '../types';

const cachedAirEnvelope = z.strictObject({
  report: airReportSchema,
  cachedAtMs: z.number(),
});

/** Air reports cached per place, to about a kilometre, tracking cached status and age. */
export function cachedAir(
  inner: AirQualityProvider,
  cache: Cache,
  clock: Clock = systemClock,
): AirQualityProvider {
  const dedupe = createDeduper<AirReport>();
  return {
    async read(place) {
      const key = `air/${place.latitude.toFixed(2)}/${place.longitude.toFixed(2)}`;
      const hit = cachedAirEnvelope.safeParse(await cache.get(key));
      if (hit.success) {
        const ageSeconds = Math.max(
          0,
          Math.floor((clock.now().getTime() - hit.data.cachedAtMs) / 1000),
        );
        return { ...hit.data.report, status: 'cached', ageSeconds };
      }
      return dedupe(key, async () => {
        const fresh = await inner.read(place);
        await cache.put(key, { report: fresh, cachedAtMs: clock.now().getTime() }, AIR_TTL_SECONDS);
        return fresh;
      });
    },
  };
}

/** Geocoding results cached per query, misses included. */
export function cachedGeocoder(inner: Geocoder, cache: Cache): Geocoder {
  const dedupe = createDeduper<Place | null>();
  return {
    find: (query) => {
      const key = `place/${encodeURIComponent(query.toLowerCase())}`;
      const entry = { key, ttlSeconds: PLACE_TTL_SECONDS, schema: placeSchema.nullable() };
      return dedupe(key, () => remember(cache, entry, () => inner.find(query)));
    },
  };
}
