/**
 * Mock upstream fixtures and full-app wiring for integration resilience tests.
 */
import * as z from 'zod';
import { createApp } from '../../src/app';
import { cachedAir, cachedGeocoder } from '../../src/features/air-quality/providers/cached';
import { fallbackAir, fallbackGeocoder } from '../../src/features/air-quality/providers/fallback';
import { openMeteoAir } from '../../src/features/air-quality/providers/open-meteo-air';
import { openMeteoGeocoder } from '../../src/features/air-quality/providers/open-meteo-geocoder';
import { typicalAir } from '../../src/features/air-quality/providers/typical-air';
import { typicalGeocoder } from '../../src/features/air-quality/providers/typical-geocoder';
import { fallbackPlanGenerator } from '../../src/features/assistant/generators/fallback';
import { rulePlanGenerator } from '../../src/features/assistant/generators/rules';
import { modelPlanGenerator, modelSources } from '../../src/features/assistant/service';
import { createCircuitBreaker } from '../../src/lib/circuit-breaker';
import type { HttpGet } from '../../src/lib/ports';
import { scriptedText } from './assistant-fakes';
import { memoryCache, recordingLogger } from './fakes';

/** Mock Open-Meteo geocoding payload for Delhi. */
export const GEO_OK = {
  results: [{ name: 'Delhi', latitude: 28.65, longitude: 77.23, admin1: 'DL', country: 'IN' }],
};

/** Mock Open-Meteo air quality payload for Delhi. */
export const AIR_OK = {
  timezone: 'Asia/Kolkata',
  current: {
    time: '2026-11-20T15:30',
    us_aqi: 180,
    pm2_5: 140,
    pm10: 200,
    us_aqi_pm2_5: 180,
    us_aqi_pm10: 80,
    us_aqi_nitrogen_dioxide: 20,
    us_aqi_ozone: 15,
    us_aqi_sulphur_dioxide: 10,
  },
  hourly: { time: ['2026-11-20T15:00', '2026-11-20T22:00'], pm2_5: [140, 220] },
};

const bodySchema = z.object({
  air: z.object({ status: z.string(), ageSeconds: z.number() }).optional(),
  source: z.string().optional(),
});

/** Parse the JSON response body for resilience assertions. */
export const bodyOf = async (res: Response): Promise<z.infer<typeof bodySchema>> =>
  bodySchema.parse(await res.json());

/** Build a real Hono app wired with resilient Open-Meteo providers and failing AI. */
export function setupResilientApp(
  get: HttpGet,
  opts?: { allowRate?: boolean; now?: () => number },
) {
  const clock = { now: () => new Date(opts?.now ? opts.now() : 1_000_000) };
  const logger = recordingLogger();
  const cache = memoryCache();
  const breaker = createCircuitBreaker(clock, 2, 10_000);
  const fetchOptions = { maxAttempts: 2, baseDelayMs: 1, sleep: async () => undefined };
  const air = fallbackAir(
    cachedAir(openMeteoAir(get, { timeoutMs: 20, breaker, logger, fetchOptions }), cache, clock),
    typicalAir(clock),
    logger,
  );
  const geocoder = fallbackGeocoder(
    cachedGeocoder(openMeteoGeocoder(get, { timeoutMs: 20, fetchOptions }), cache),
    typicalGeocoder,
    logger,
  );
  const ai = scriptedText(new Error('down'), new Error('down'));
  const generator = fallbackPlanGenerator(
    modelPlanGenerator(modelSources(ai), logger),
    rulePlanGenerator,
    logger,
  );
  const limiter = { allow: async () => opts?.allowRate ?? true };
  const assets = { fetch: async () => new Response('ok') };
  return { app: createApp({ geocoder, air, generator, limiter, assets, logger }), cache, breaker };
}
