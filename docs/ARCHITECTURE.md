# BreathePure Architecture

BreathePure uses a **ports-and-adapters** architecture so the exact same Hono
application (`src/app.ts`) runs on both **Cloudflare Workers** (`src/index.ts`)
and **Vercel Functions** (`server/vercel.ts` → bundled to `api/index.js`).

## Runtime Composition

- **Cloudflare Workers (`src/index.ts`):**
  - `Cache`: `edgeCache(caches.default)`
  - `RateLimiter`: `bindingRateLimiter(env.RATE_LIMITER)`
  - `AI`: `workersAi(env.AI)` + optional `nvidia(httpPost, key)`
- **Vercel Serverless (`server/vercel.ts`):**
  - `Cache` & `RateLimiter`: `redisCache` / `redisRateLimiter` over
    Upstash/Vercel KV REST API when configured, falling back cleanly to bounded
    `memoryCacheWithTtl` / `memoryRateLimiter` (`src/lib/memory-ports.ts`).
  - `AI`: optional `nvidia(httpPost, key)` with `rulePlanGenerator` fallback.

## Request Lifecycle (`POST /api/plan` & `POST /api/assistant`)

1. `withRequestId` assigns a UUID `requestId` (`AsyncLocalStorage`) and sets
   `x-request-id`.
2. `hardenReplies` applies CSP, HSTS, `X-Frame-Options: DENY`,
   `Referrer-Policy`, and `Permissions-Policy`.
3. `admissionGate` enforces `requireJson`, `sameOriginOnly`, `withinSizeLimit`
   (`4096` bytes), and `withinRateLimit` (`clientIp` via `cf-connecting-ip`,
   `x-real-ip`, `x-forwarded-for`).
4. `readValidated` streams up to `MAX_BODY_BYTES` and validates against
   `profileSchema` (Zod).
5. `prepareBrief` runs `lookupAir` (under `LOOKUP_DEADLINE_MS = 8000 ms`,
   retries + circuit breaker + offline `typicalAir` fallback), computes
   `situationOf`, `buildPlan`, and `adviceFor` deterministically.
6. `/api/assistant` passes the finished brief through `prompt-builder` (with
   `prompt-guard` screening, stripping, and UUID nonce fencing), validates the
   structured JSON output with Zod + `number-firewall` (fact-ID-bound
   numerals) + `risk-claims`, and falls back to `rulePlanGenerator` if any model
   fails or is rejected.
