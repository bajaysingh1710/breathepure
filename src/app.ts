/**
 * The HTTP application: middleware, the feature routes and the fallbacks,
 * assembled around injected dependencies. Routes are in features/plan/routes.ts
 * and features/assistant/routes.ts; dependencies are chosen in src/index.ts.
 */
import { Hono } from 'hono';
import { LIMITS } from './config/limits';
import { SERVICE_NAME } from './config/runtime';
import { deepHealthCheck } from './features/air-quality/health';
import type { AirSources } from './features/air-quality/types';
import { assistantRoutes } from './features/assistant/routes';
import type { PlanGenerator } from './features/assistant/types';
import { planRoutes } from './features/plan/routes';
import type { AssetServer, Logger } from './lib/ports';
import { admissionGate } from './middleware/admission';
import { requireJson, sameOriginOnly, withinSizeLimit } from './middleware/admission-rules';
import { errorReply } from './middleware/error-handler';
import { type RateLimiter, withinRateLimit } from './middleware/rate-limit';
import { withRequestId } from './middleware/request-id';
import { hardenReplies } from './middleware/security-headers';

/** Everything the HTTP layer needs, supplied by the composition root. */
export interface AppDeps extends AirSources {
  generator: PlanGenerator;
  limiter: RateLimiter;
  assets: AssetServer;
  logger: Logger;
}

/** Build the application around its dependencies. */
export function createApp(deps: AppDeps): Hono {
  const app = new Hono();
  // Cheapest rule first; the rate limit runs last, so a refused request never spends the budget.
  const gate = admissionGate([
    requireJson,
    sameOriginOnly,
    withinSizeLimit,
    withinRateLimit(deps.limiter),
  ]);
  app.use('*', withRequestId);
  app.use('*', hardenReplies);
  const sources = { geocoder: deps.geocoder, air: deps.air, logger: deps.logger };
  app.get('/api/health', async (c) => {
    if (c.req.query('deep') !== '1') {
      return c.json({ status: 'ok', service: SERVICE_NAME, limits: LIMITS });
    }
    const result = await deepHealthCheck(sources);
    return c.json(
      { status: result.ok ? 'ok' : 'degraded', service: SERVICE_NAME, checks: result.checks },
      result.ok ? 200 : 503,
    );
  });
  app.route('/api', planRoutes({ sources, gate }));
  app.route('/api', assistantRoutes({ sources, generator: deps.generator, gate }));
  app.onError(errorReply(deps.logger));
  app.options('/api/*', (c) => c.body(null, 204, { Allow: 'GET, POST, HEAD, OPTIONS' }));
  app.all('/api/*', (c) => c.json({ error: 'Not found', code: 'not_found' }, 404));
  app.get('*', (c) => deps.assets.fetch(c.req.raw));
  return app;
}
