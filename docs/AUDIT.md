# BreathePure Upgrade Audit (`docs/AUDIT.md`)

Baseline audit of the inherited `clean-air` codebase before rebranding and
upgrading to **BreathePure**
(`https://github.com/bajaysingh1710/breathepure.git`).

## 1. Baseline Checks (Before)

| Check            | Command                | Result                       | Notes                                                                          |
| ---------------- | ---------------------- | ---------------------------- | ------------------------------------------------------------------------------ |
| Install          | `npm ci`               | Pass (307 packages)          | 0 vulnerabilities                                                              |
| Audit            | `npm audit`            | Pass                         | 0 vulnerabilities                                                              |
| Generate         | `npm run generate`     | Pass                         | `wrangler types` + `scripts/build-assets.mjs`                                  |
| Typecheck        | `npm run typecheck`    | Pass                         | `tsconfig.json` has `exactOptionalPropertyTypes: false`                        |
| Lint             | `npm run lint`         | Pass                         | ESLint strict + size limits (0 warnings)                                       |
| Format           | `npm run format:check` | Fail (257 files)             | Windows CRLF checkout vs LF `.prettierrc.json`                                 |
| Tests & Coverage | `npm test`             | 456/467 passed (94/98 files) | 11 Windows-only failures (CRLF + `\` path separators in convention/a11y tests) |

## 2. Defect Verification (STEP 2)

1. **SECURITY.md & `security.txt` (Confirmed):**
   - `SECURITY.md` Section 7 and `public/.well-known/security.txt` point to
     `https://github.com/uditjainstjis/clean-air/security/advisories/new` and
     `https://clean-air.seriouss.workers.dev/.well-known/security.txt`.
2. **AI Number Firewall (`src/features/assistant/number-firewall.ts`)
   (Confirmed):**
   - `unsupportedNumbers()` only checks whether numerals appear anywhere in
     `factsOf(brief)\n${profile.notes}`. It does not tie numbers to specific
     fact IDs or claims, allowing a model to attach a real number from one fact
     to an unrelated claim.
3. **Prompt Guard (`src/lib/prompt-guard/` & `src/features/assistant/`)
   (Confirmed / Partial):**
   - `SYSTEM_PROMPT` (`prompt.ts`) is static and does not concatenate user
     input; user notes and geocoder place names are passed in the user message
     (`prompt-builder.ts`) fenced with random UUID nonces (`fence.ts`).
   - However, `rules/` only covers English literal patterns with no paraphrase
     or multilingual adversarial test coverage, and model output validation
     lacks fact-ID citation verification.
4. **Open-Meteo Reliability (`src/lib/fetch-json.ts`,
   `src/features/air-quality/providers/`) (Confirmed):**
   - `fetchJson` performs a single `fetch` under `withTimeout`
     (`UPSTREAM_TIMEOUT_MS = 4000`). No retries with exponential backoff +
     jitter, no circuit breaker, and no structured logging of transient upstream
     failures/retries.
   - Upstream responses are already validated with Zod (`open-meteo-schemas.ts`
     and `air-quality/schemas.ts`).
5. **Data Freshness (`src/features/air-quality/types.ts`, `providers/cached.ts`,
   `public/js/render-air.js`) (Confirmed):**
   - `AirReport` has `source: 'live' | 'typical'` and optional `observedAt`, but
     lacks `status: 'live' | 'cached' | 'offline-fallback'` and reading `age`.
     Cached readings are indistinguishable from live readings, and the UI has no
     dedicated stale/cached/offline-fallback badge.
6. **Integration & Reliability Tests (Confirmed):**
   - Existing tests use unit fakes; there are no integration-style mock-server
     tests for upstream timeouts, malformed upstream payloads, HTTP 429 rate
     limits, cache expiry, recovery after downtime, or AI provider failure.
     Coverage gate is 100% across `src/` and `public/js/`.

## 3. Investigation Items (STEP 3)

1. **AQI Breakpoints & Pollutant Conversions
   (`src/features/air-quality/aqi.ts`):**
   - `PM25_BREAKPOINTS` matches the 2024 US EPA PM2.5 AQI breakpoints
     (`0–9.0 -> 0–50`, `9.1–35.4 -> 51–100`, `35.5–55.4 -> 101–150`,
     `55.5–125.4 -> 151–200`, `125.5–225.4 -> 201–300`,
     `225.5–325.4 -> 301–500`). Live AQI and per-pollutant sub-indices come
     directly from Open-Meteo (`us_aqi`, `us_aqi_*`).
2. **Timezone Handling (`open-meteo-air.ts`, `typical-air.ts`, `calendar.ts`):**
   - Live Open-Meteo requests pass `timezone=auto` and derive `local.timeZone`,
     `local.date`, and local hours from ISO local timestamps.
   - Offline `typicalAir` approximates local hour via solar longitude
     (`Math.round(longitude / 15)`) and omits `local` (so Calendar links are
     omitted offline).
3. **Cache Concurrency (`src/lib/remember.ts`):**
   - **Gap found:** `remember()` has no in-flight request deduplication;
     concurrent requests for the same uncached key trigger duplicate upstream
     fetches (cache stampede).
4. **Rate Limiting Across Worker Instances (`src/middleware/rate-limit.ts`,
   `wrangler.jsonc`):**
   - Uses Cloudflare's `RATE_LIMITER` binding (`30` req / `60` s per
     `cf-connecting-ip`), which is eventually consistent per edge location
     (POP). For globally strict per-IP limits across all POPs, a Durable Object
     rate limiter would be required; documented as an architectural trade-off.

## 4. After Upgrade (STEP 7)

| Check            | Command                              | Result                     | Notes                                                                    |
| ---------------- | ------------------------------------ | -------------------------- | ------------------------------------------------------------------------ |
| Install & Audit  | `npm ci` / `npm audit`               | Pass                       | 0 vulnerabilities across 374 packages                                    |
| Generate & Build | `npm run generate` / `npm run build` | Pass                       | `wrangler types`, shared JS/d.ts, `public/_headers`                      |
| Typecheck        | `npm run typecheck`                  | Pass                       | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes: true` |
| Lint             | `npm run lint`                       | Pass                       | ESLint 10 strict + size/complexity limits, 0 warnings                    |
| Format           | `npm run format:check`               | Pass                       | LF normalized via `.gitattributes` and Prettier 3                        |
| Tests & Coverage | `npm test`                           | 491/491 passed (102 files) | 100% Statements, Branches, Functions, Lines                              |

### Summary of Changes

1. **Rebrand & Attribution:** Renamed package, Worker, service name, cache
   origin, UI copy, theme storage key, and security contacts to **BreathePure**
   (`https://github.com/bajaysingh1710/breathepure.git`), preserving `LICENSE`
   and crediting Udit Jain in `README.md`.
2. **Security & AI Guardrails:**
   - Updated `SECURITY.md` Section 7 and `public/.well-known/security.txt` to
     the new repo advisory URL and canonical path.
   - Upgraded `src/features/assistant/number-firewall.ts`, `facts.ts`,
     `schemas.ts`, and `reply-issues.ts` so every AI statement cites
     deterministic `factIds` validated by Zod, rejecting unknown fact IDs and
     numbers not present in the cited facts.
   - Added paraphrase and multilingual adversarial tests in
     `test/lib/prompt-guard/scan.test.ts` and
     `test/features/assistant/prompt-builder.test.ts`, verifying system/user
     separation and independent output validation.
3. **Reliability & Freshness:**
   - Added exponential backoff with jitter, retryable 429/5xx handling, circuit
     breaker (`src/lib/circuit-breaker.ts`), and structured logging in
     `src/lib/fetch-json.ts`.
   - Added `createDeduper` in `src/lib/remember.ts` to deduplicate concurrent
     in-flight cache misses.
   - Added `status: 'live' | 'cached' | 'offline-fallback'` and `ageSeconds` to
     `AirReport` / `AirView`, with a freshness badge in the UI
     (`public/js/render-air.js`).
   - Added end-to-end integration tests (`test/integration/resilience.test.ts`)
     for timeouts, malformed payloads, 429 rate limits, cache expiry,
     circuit-breaker recovery, and AI failure.
4. **SEO, Code Quality & Tooling:**
   - Added canonical URL, Open Graph, Twitter cards, JSON-LD (`WebApplication`),
     `public/manifest.webmanifest`, `public/robots.txt`, and
     `public/sitemap.xml` (updating `manifest-src 'self'` in
     `security-policy.ts`).
   - Enabled `exactOptionalPropertyTypes: true`, added Zod startup env
     validation (`src/config/env.ts`), configured Husky + `lint-staged` +
     `commitlint`, and added explicit build step in `.github/workflows/ci.yml`.

### Unverified Outside Local Hermetic Suite

- **Live Cloudflare Workers deployment & Lighthouse audit:** Live
  `wrangler deploy`, live Workers AI / NVIDIA NIM API calls, and browser
  Lighthouse scores on the deployed URL require Cloudflare/API credentials and
  were not executed in this offline environment.
