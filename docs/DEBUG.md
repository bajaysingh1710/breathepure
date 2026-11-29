# BreathePure Debug Report (`docs/DEBUG.md`)

## 1. Root Causes Found

1. **Unbundled Extensionless ESM Imports on Vercel (`ERR_MODULE_NOT_FOUND`, 500
   on `/api/*`):**
   - **Symptom:** Searching a city on Vercel returned HTTP `500` on `/api/*`.
   - **Root Cause:** `package.json` sets `"type": "module"`, and the previous
     `api/index.ts` used extensionless TypeScript imports (e.g. `../src/app`).
     `@hono/vercel`'s `handle(app)` is already Web-standard
     (`(req) => app.fetch(req)`), so the handler signature was not the issue;
     rather, running the unbundled ESM function in Node.js crashed with
     `ERR_MODULE_NOT_FOUND`. Vitest masked this because Vitest's module resolver
     handles extensionless imports.
   - **Fix:** Moved the Vercel entry source to `server/vercel.ts` (keeping named
     exports `GET`, `POST`, `OPTIONS`, `HEAD`), added `esbuild` as an explicit
     devDependency, added `npm run build:vercel`
     (`esbuild server/vercel.ts --bundle --platform=node --format=esm --target=node22 --outfile=api/index.js`)
     to `npm run build`, and gitignored `api/index.js`.
2. **Vercel Rate Limit Keying (`src/middleware/rate-limit.ts`):**
   - **Symptom:** `withinRateLimit` only checked `cf-connecting-ip`, which is
     absent on Vercel, causing all Vercel visitors to share a single `'local'`
     rate-limit bucket.
   - **Fix:** Added `clientIp(request)` checking `cf-connecting-ip`,
     `x-real-ip`, the first entry of `x-forwarded-for`, and finally `'local'`,
     with 100% test coverage in `test/middleware/rate-limit.test.ts`.
3. **Vercel Headers, Timeout & Domain Drift (`vercel.json`,
   `src/config/site.ts`, `scripts/build-assets.mjs`):**
   - **Symptom:** Vercel ignores Cloudflare's `public/_headers`, had no
     `maxDuration` for `/api/assistant`, and SEO files referenced
     `https://breathepure.workers.dev`.
   - **Fix:** Added `headers` (mirroring `src/config/security-policy.ts`) and
     `functions["api/index.js"].maxDuration: 45` to `vercel.json`. Centralized
     `SITE_URL` (`https://breathepure.vercel.app`) in `src/config/site.ts` and
     generated `public/robots.txt`, `public/sitemap.xml`, and
     `public/manifest.webmanifest` in `scripts/build-assets.mjs`.

4. **HTTP 500 & Missing Diagnostics on `origin/main` (`ba2742a`):**
   - **Symptom:** The deployed Vercel app displayed
     `"The request failed (500). Please try again."` without a `requestId` when
     building a plan.
   - **Root Cause:** `origin/main` (`ba2742a`) had reverted PR #13
     (`fix/lookup-deadline`) via PR #14 and did not yet include
     `feat/request-id-diagnostics` (`cd01c4d`). Without `cd01c4d`, unhandled
     errors did not emit `requestId` / `x-request-id` or structured
     `unhandled_error` logs.
   - **Fix:** Restored `LOOKUP_DEADLINE_MS` (`8000 ms`), `UPSTREAM_TIMEOUT_MS`
     (`3000 ms`), `UPSTREAM_MAX_ATTEMPTS` (`2`), `withRequestId` +
     `x-request-id` correlation, `/api/health?deep=1`, `OPTIONS /api/*`
     (`204 Allow`), bounded in-memory ports (`src/lib/memory-ports.ts`),
     optional shared Redis REST ports (`src/lib/redis-ports.ts`), and `#results`
     hiding on failed subsequent plan submissions (`public/js/main.js`).

5. **HTTP 500 & Missing Diagnostics on `origin/main` (`ba2742a`):**
   - **Symptom:** The deployed Vercel app displayed
     `"The request failed (500). Please try again."` without a `requestId` when
     building a plan.
   - **Root Cause:** `origin/main` (`ba2742a`) had reverted PR #13
     (`fix/lookup-deadline`) via PR #14 and did not yet include
     `feat/request-id-diagnostics` (`cd01c4d`). Without `cd01c4d`, unhandled
     errors did not emit `requestId` / `x-request-id` or structured
     `unhandled_error` logs.
   - **Fix:** Restored `LOOKUP_DEADLINE_MS` (`8000 ms`), `UPSTREAM_TIMEOUT_MS`
     (`3000 ms`), `UPSTREAM_MAX_ATTEMPTS` (`2`), `withRequestId` +
     `x-request-id` correlation, `/api/health?deep=1`, `OPTIONS /api/*`
     (`204 Allow`), bounded in-memory ports (`src/lib/memory-ports.ts`),
     optional shared Redis REST ports (`src/lib/redis-ports.ts`), and `#results`
     hiding on failed subsequent plan submissions (`public/js/main.js`).

## 2. Verification Results

- **`npm run build` & Bundled ESM Smoke Test:**
  - `esbuild` produced `api/index.js` (`339.5kb`).
  - `node -e "import('./api/index.js')..."` verified exports
    `['GET', 'HEAD', 'OPTIONS', 'POST']`, `GET /api/health` -> `200`, and
    `POST /api/plan` (Delhi family profile) -> `200` (`Delhi live`).
- **`npm run check` & `npm audit`:** Passed (`typecheck`, `lint`,
  `format:check`, all tests at **100%** coverage across statements, branches,
  functions, lines, **0** vulnerabilities).
- **Local `wrangler dev --local`:** Verified `GET /`, all static assets,
  `GET /api/health`, `POST /api/plan` (`live` -> `cached`), and
  `POST /api/assistant` (`rules` fallback).

## 3. Unverified in This Environment

- **Live Vercel Production Deployment:** Requires pushing and deploying on
  Vercel's hosted infrastructure (`vercel.json` headers, `maxDuration: 45`, and
  `NVIDIA_API_KEY` env var in production).
- **Live Chrome DevTools Session:** Chrome remote debugging
  (`DevToolsActivePort`) was unavailable on this machine, so DOM/a11y checks
  were verified via `jsdom` + `axe-core` and live HTTP checks against the
  bundled handler and `wrangler dev --local`.
