# BreathePure Debug Report (`docs/DEBUG.md`)

## 1. Reproduction & Environment Checks

- **Repository & Remotes:** `origin` is
  `https://github.com/bajaysingh1710/breathepure.git` (not the original
  `aaradhyaalapati/Clean-Air` repo).
- **Build, Typecheck, Lint, Tests:**
  - `npm run build`: Passed (`scripts/build-assets.mjs` generated
    `public/js/shared/*` and `public/_headers`).
  - `npm run typecheck`: Passed (`tsconfig.json` with
    `exactOptionalPropertyTypes: true` and `noUncheckedIndexedAccess: true`,
    plus `tsconfig.dom.json` and `tsconfig.app.json`).
  - `npm run lint`: Passed (`eslint . --max-warnings 0`).
  - `npm test`: Passed (100% coverage across statements, branches, functions,
    lines).
- **Wrangler Dev (`npx wrangler dev --port 8787`):**
  - Without `--local`, `wrangler dev` exited with code `1`:
    ```text
    X [ERROR] Failed to start the remote proxy session. Error reloading remote server: In a non-interactive environment, it's necessary to set a CLOUDFLARE_API_TOKEN environment variable for wrangler to work.
    ```
  - With `npx wrangler dev --port 8787 --local`, the Worker started on
    `http://127.0.0.1:8787` and served:
    - `GET /` and all 14 static assets (`/css/*`, `/js/*`, `/js/shared/*`,
      `/favicon.svg`, `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml`,
      `/.well-known/security.txt`) -> `200 OK`.
    - `GET /api/health` -> `200 OK`
      (`{"status":"ok","service":"breathepure",...}`).
    - `POST /api/plan` (1st call, Delhi) -> `200 OK` with live Open-Meteo data
      (`source: "live"`, `status: "live"`, `ageSeconds: 0`, `aqi: 226`,
      `pm25: 227.2`).
    - `POST /api/plan` (2nd call, Delhi) -> `200 OK` with cached reading
      (`status: "cached"`, `ageSeconds: 99`).
    - `POST /api/assistant` -> `200 OK` (`source: "rules"` after local Workers
      AI binding logged `Error: Binding AI needs to be run remotely`).

## 2. Root Causes Found

1. **Vercel Node.js Serverless Handler Signature (`api/index.ts:64`):**
   - **Symptom:** On Vercel Node.js runtime, `export default handle(app)` uses
     the legacy `(IncomingMessage, ServerResponse)` signature rather than Web
     Standard `Request -> Response`, which fails when `handle(app)` passes
     `IncomingMessage` into `app.fetch(req)`.
   - **Root Cause:** `api/index.ts` exported `default handle(app)` instead of
     named HTTP method exports (`GET`, `POST`, `OPTIONS`, `HEAD`) required by
     Vercel's Web Standard handler detection.
   - **Fix:** Exported `GET`, `POST`, `OPTIONS`, and `HEAD` from `api/index.ts`
     and added unit tests in `test/api/vercel.test.ts`.
2. **Local `.vercel/` Gitignore Coverage (`.gitignore:7`):**
   - **Symptom:** Running `vercel` CLI locally could leave untracked `.vercel/`
     metadata.
   - **Fix:** Added `.vercel/` to `.gitignore`.

## 3. Verified & Unverified

- **Verified:**
  - `npm run build`, `npm run typecheck`, `npm run lint`, `npm run check`
    (including 100% coverage gate), and `npm audit` (0 vulnerabilities).
  - Live `wrangler dev --local` HTTP flow: homepage, static assets,
    `/api/health`, `/api/plan` (both `live` and `cached` with `ageSeconds`), and
    `/api/assistant` (rule fallback when remote AI binding is unavailable).
  - Offline fallback, upstream timeout, 429 rate limits, malformed Open-Meteo
    payloads, cache expiry, and circuit-breaker recovery via
    `test/integration/resilience.test.ts` and `test/api/vercel.test.ts`.
- **Unverified in This Environment:**
  - **Live Chrome DevTools browser session:** Chrome remote debugging
    (`DevToolsActivePort`) was unavailable in this environment, so live browser
    console/DOM interaction on `http://127.0.0.1:8787` was verified via
    `jsdom` + `axe-core` tests and `Invoke-WebRequest` HTTP checks instead.
  - **Live Vercel & Cloudflare Production Deployments:** Require external Vercel
    / Cloudflare authentication.
