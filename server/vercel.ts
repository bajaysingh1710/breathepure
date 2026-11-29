/**
 * Vercel serverless entrypoint: adapts the Hono application for Vercel Functions
 * while static assets in public/ are served by Vercel's CDN.
 */
import { handle } from '@hono/vercel';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { CIRCUIT_COOLDOWN_MS, CIRCUIT_FAILURE_THRESHOLD } from '../src/config/runtime';
import { cachedAir, cachedGeocoder } from '../src/features/air-quality/providers/cached';
import { fallbackAir, fallbackGeocoder } from '../src/features/air-quality/providers/fallback';
import { openMeteoAir } from '../src/features/air-quality/providers/open-meteo-air';
import { openMeteoGeocoder } from '../src/features/air-quality/providers/open-meteo-geocoder';
import { typicalAir } from '../src/features/air-quality/providers/typical-air';
import { typicalGeocoder } from '../src/features/air-quality/providers/typical-geocoder';
import { cachedPlanGenerator } from '../src/features/assistant/generators/cached';
import { fallbackPlanGenerator } from '../src/features/assistant/generators/fallback';
import { rulePlanGenerator } from '../src/features/assistant/generators/rules';
import { nvidia } from '../src/features/assistant/nvidia';
import { modelPlanGenerator, modelSources } from '../src/features/assistant/service';
import { createCircuitBreaker } from '../src/lib/circuit-breaker';
import { systemClock } from '../src/lib/clock';
import { consoleLogger } from '../src/lib/logger';
import { memoryCacheWithTtl, memoryRateLimiter } from '../src/lib/memory-ports';
import type { HttpGet, HttpPost } from '../src/lib/ports';
import { resolveRedisConfig } from '../src/lib/redis-client';
import { redisCache, redisRateLimiter } from '../src/lib/redis-ports';

const httpGet: HttpGet = (url, signal) =>
  fetch(url, { signal, headers: { accept: 'application/json' } });
const httpPost: HttpPost = (url, init) => fetch(url, { method: 'POST', ...init });

function composePorts(env: ReturnType<typeof parseEnv>, logger: typeof consoleLogger) {
  const localCache = memoryCacheWithTtl(systemClock);
  const localLimiter = memoryRateLimiter(systemClock);
  const config = resolveRedisConfig(env);
  if (!config) return { cache: localCache, limiter: localLimiter };
  const opts = { config, clock: systemClock, logger, post: httpPost };
  return { cache: redisCache(opts, localCache), limiter: redisRateLimiter(opts, localLimiter) };
}

function readVercelEnv() {
  return parseEnv({
    NVIDIA_API_KEY: process.env['NVIDIA_API_KEY'],
    KV_REST_API_URL: process.env['KV_REST_API_URL'],
    KV_REST_API_TOKEN: process.env['KV_REST_API_TOKEN'],
    UPSTASH_REDIS_REST_URL: process.env['UPSTASH_REDIS_REST_URL'],
    UPSTASH_REDIS_REST_TOKEN: process.env['UPSTASH_REDIS_REST_TOKEN'],
  });
}

function composeVercel() {
  const logger = consoleLogger;
  const env = readVercelEnv();
  const { cache, limiter } = composePorts(env, logger);
  const breaker = createCircuitBreaker(systemClock, CIRCUIT_FAILURE_THRESHOLD, CIRCUIT_COOLDOWN_MS);
  const geocoder = cachedGeocoder(openMeteoGeocoder(httpGet, { breaker, logger }), cache);
  const air = cachedAir(openMeteoAir(httpGet, { breaker, logger }), cache);
  const key = env.NVIDIA_API_KEY;
  const generator = key
    ? fallbackPlanGenerator(
        cachedPlanGenerator(
          modelPlanGenerator(modelSources(ruleToTextFallback(), nvidia(httpPost, key)), logger),
          cache,
        ),
        rulePlanGenerator,
        logger,
      )
    : rulePlanGenerator;
  return createApp({
    geocoder: fallbackGeocoder(geocoder, typicalGeocoder, logger),
    air: fallbackAir(air, typicalAir(systemClock), logger),
    generator,
    limiter,
    assets: { fetch: () => Promise.resolve(new Response('Not found', { status: 404 })) },
    logger,
  });
}

function ruleToTextFallback() {
  return { complete: () => Promise.reject(new Error('Workers AI unavailable on Vercel')) };
}

const app = composeVercel();

const handler = handle(app);

/** Vercel Web-Standard HTTP method handlers. */
export const GET = handler;
/** Vercel POST handler. */
export const POST = handler;
/** Vercel OPTIONS handler. */
export const OPTIONS = handler;
/** Vercel HEAD handler. */
export const HEAD = handler;
