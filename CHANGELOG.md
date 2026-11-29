# Changelog

All notable changes to **BreathePure** are documented in this file.

## Unreleased

### Fixed

- **HTTP 500 & Lookup Reliability:** Restored the `8000 ms` overall lookup
  deadline (`LOOKUP_DEADLINE_MS`), `3000 ms` per-attempt upstream timeout,
  `UPSTREAM_MAX_ATTEMPTS = 2`, request-correlated `x-request-id` / `requestId`
  diagnostics, and `/api/health?deep=1`.
- **Vercel `OPTIONS` Preflight Handling:** Added `app.options('/api/*', ...)`
  returning `204 No Content` with `Allow: GET, POST, HEAD, OPTIONS` and security
  headers (without permissive CORS headers).
- **Stale Results on Failed Re-submission:** Cleared/hid `#results` in
  `public/js/main.js` when a subsequent `loadPlan` call fails so an older plan
  is never shown alongside an error.

### Added

- **Distributed Redis REST Ports (`src/lib/redis-ports.ts`):** Zero-dependency
  `fetch`-based `redisCache` and `redisRateLimiter` supporting
  `KV_REST_API_URL`/`KV_REST_API_TOKEN` and
  `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` with automatic fallback to
  bounded in-memory ports.
- **Bounded In-Memory Ports (`src/lib/memory-ports.ts`):** Added `maxEntries`
  caps with expired-first and oldest-entry eviction to prevent unbounded memory
  growth.
- **Documentation:** Added `CHANGELOG.md`, `docs/ARCHITECTURE.md`, and
  `docs/DEPLOYMENT.md`.
