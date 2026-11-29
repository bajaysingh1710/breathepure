<div align="center">

# ◍ BreathePure

**Live urban air quality readings, deterministic impact math, and AI-explained
health guidance for families and communities.**

[![CI](https://github.com/bajaysingh1710/breathepure/actions/workflows/ci.yml/badge.svg)](https://github.com/bajaysingh1710/breathepure/actions/workflows/ci.yml)
[![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](TESTING.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9%20Strict-blue.svg)](tsconfig.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

---

## Features

- **Live & Transparent Air Quality** — US AQI, PM2.5, PM10, dominant pollutant,
  and a 24-hour PM2.5 outlook from Open-Meteo (`timezone=auto`), with non-colour
  AQI symbols and explicit **Live / Cached (with age) / Offline fallback**
  freshness badges.
- **Deterministic Impact Engine** — Calculates PM2.5 avoided (µg/day), PM2.5 not
  emitted (g/week), and CO₂e saved (kg/week) from cited published factors and
  labelled assumptions—never by an LLM.
- **Grounded GenAI Assistant** — Explains the computed plan in plain language
  (NVIDIA Nemotron or Cloudflare Workers AI), enforced by a **fact-ID-bound
  number firewall**, strict Zod schema validation, and rule-based fallback.
- **Defense-in-Depth Prompt Security** — Multi-rule prompt-injection screening,
  sentence stripping, random UUID nonce fencing, system/user role separation,
  and independent output validation.
- **Resilient Upstream Pipeline** — Per-provider timeouts, exponential backoff
  with jitter, circuit breaker, in-flight cache deduplication, and automatic
  offline fallback.
- **Accessible & Lightweight** — WCAG 2.2 AA (verified with `axe-core`),
  light/dark themes, zero runtime frontend frameworks, strict CSP + Trusted
  Types, SEO metadata + JSON-LD.

## Screenshots

> _Screenshots placeholder: add desktop and mobile captures of the BreathePure
> form, live air quality card with freshness badge, and AI-explained
> recommendations here._

| Light Theme                                  | Dark Theme                                  |
| -------------------------------------------- | ------------------------------------------- |
| `docs/screenshots/light.png` _(placeholder)_ | `docs/screenshots/dark.png` _(placeholder)_ |

## Architecture

```mermaid
flowchart TD
  Page["public/: Static SPA (Edge Assets, CSP + Trusted Types)"]
  Page -->|"POST /api/plan"| App
  Page -->|"POST /api/assistant"| App
  subgraph Worker["Cloudflare Worker (Hono)"]
    Root["src/index.ts: Zod Env + Port Composition"] -.-> App
    App["src/app.ts: Security Headers, Admission Gate, Rate Limit"]
    App --> Plan["features/plan: Profile, Strategies, Planner"]
    App --> Assistant["features/assistant: Prompt, Fact-ID Firewall, Checks"]
    Assistant --> Plan
    Assistant --> Guard["lib/prompt-guard: Screen, Strip, Nonce Fence"]
    Plan --> Air["features/air-quality: Retries, Circuit Breaker, Cache Dedupe"]
    Plan --> Impact["features/impact: Pure Formulas & Cited Factors"]
  end
  Air -->|"Cache -> Live -> Offline Fallback"| OpenMeteo[("Open-Meteo APIs")]
  Assistant -->|"Cache -> Models -> Rules Fallback"| WorkersAI[("Cloudflare Workers AI")]
  Assistant -.->|"Optional Primary (NVIDIA_API_KEY)"| NVIDIA[("NVIDIA NIM API")]
```

## Tech Stack

| Layer             | Technology                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime           | Cloudflare Workers (`workerd`), Static Assets                                                                                                     |
| Language          | TypeScript 5.9 (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`)                                                               |
| HTTP & Validation | Hono 4.13, Zod 4.6 at every trust boundary                                                                                                        |
| AI Inference      | Cloudflare Workers AI (`mistral-small-3.1-24b-instruct`, `llama-3.3-70b-instruct-fp8-fast`), optional NVIDIA NIM                                  |
| Air Data          | Open-Meteo Air Quality & Geocoding APIs (keyless)                                                                                                 |
| Testing & Quality | Vitest 4.1 (`@cloudflare/vitest-pool-workers` + `jsdom`), `axe-core`, Istanbul (100% gate), ESLint 10, Prettier 3, Husky, lint-staged, commitlint |

## Quick Start

```bash
git clone https://github.com/bajaysingh1710/breathepure.git
cd breathepure
npm ci
npm run check     # generate types/assets, typecheck, lint, format:check, tests + 100% coverage
npm audit         # verify 0 dependency vulnerabilities
npm run dev       # start local Cloudflare Worker at http://localhost:8787
```

## Environment Variables & Bindings

| Name             | Kind                  | Required      | Description                                                                                                |
| ---------------- | --------------------- | ------------- | ---------------------------------------------------------------------------------------------------------- |
| `NVIDIA_API_KEY` | Worker Secret         | Optional      | When set (`wrangler secret put NVIDIA_API_KEY`), NVIDIA's hosted model is queried first before Workers AI. |
| `AI`             | Workers AI Binding    | Yes (runtime) | Configured in `wrangler.jsonc` for on-platform LLM inference.                                              |
| `RATE_LIMITER`   | Rate Limit Binding    | Yes (runtime) | Per-IP API rate limit (`30` requests / `60` s) configured in `wrangler.jsonc`.                             |
| `ASSETS`         | Static Assets Binding | Yes (runtime) | Serves `public/` from the Cloudflare edge without invoking the Worker.                                     |

## Scripts

| Script                            | Purpose                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run generate`                | Generate `worker-configuration.d.ts` and compile `public/js/shared/` + `public/_headers`. |
| `npm run build`                   | Build generated static assets via `scripts/build-assets.mjs`.                             |
| `npm run typecheck`               | Typecheck Worker, DOM tests, and JSDoc-typed frontend JS.                                 |
| `npm run lint`                    | Run ESLint with `--max-warnings 0` and strict complexity/size limits.                     |
| `npm run format` / `format:check` | Format or verify formatting with Prettier.                                                |
| `npm test`                        | Run Vitest (`workers` + `dom` projects) with 100% Istanbul coverage gate.                 |
| `npm run check`                   | Full local & CI verification pipeline.                                                    |
| `npm run dev` / `deploy`          | Run locally or deploy to Cloudflare Workers via Wrangler.                                 |

## Testing

The suite runs hermetically in both `workerd`
(`@cloudflare/vitest-pool-workers`) and `jsdom`, with a **100% coverage
threshold** across statements, branches, functions, and lines enforced in
[`vitest.config.ts`](vitest.config.ts). It includes unit tests, integration
resilience tests (timeouts, malformed upstream payloads, 429 rate limits, cache
expiry, circuit-breaker recovery, AI fallback), `axe-core` accessibility audits,
and architectural convention checks. See [`TESTING.md`](TESTING.md).

## Deployment (Cloudflare Workers)

```bash
npx wrangler login
npx wrangler secret put NVIDIA_API_KEY   # optional
npm run deploy
```

## Deploy to Vercel

- **Build Command:** `npm run build` (runs `scripts/build-assets.mjs` and
  bundles `server/vercel.ts` into `api/index.js` via `esbuild`)
- **Output Directory:** `public`
- **Environment Variables:** `NVIDIA_API_KEY` _(optional)_ — when set in Vercel
  Project Settings, NVIDIA's hosted model is queried for assistant explanations.

> **Platform Notes:** Cloudflare Workers AI is only available on Cloudflare
> Workers, so on Vercel the assistant uses `NVIDIA_API_KEY` (when configured) or
> falls back to the deterministic rule-based generator (`rulePlanGenerator`).
> In-memory caching and rate limiting (`src/lib/memory-ports.ts`) are per
> serverless instance on Vercel.

## Deploy to Vercel

- **Build Command:** `npm run build` (runs `scripts/build-assets.mjs` and
  bundles `server/vercel.ts` into `api/index.js` via `esbuild`)
- **Output Directory:** `public`
- **Environment Variables:** `NVIDIA_API_KEY` _(optional)_ — when set in Vercel
  Project Settings, NVIDIA's hosted model is queried for assistant explanations.

> **Platform Notes:** Cloudflare Workers AI is only available on Cloudflare
> Workers, so on Vercel the assistant uses `NVIDIA_API_KEY` (when configured) or
> falls back to the deterministic rule-based generator (`rulePlanGenerator`).
> In-memory caching and rate limiting (`src/lib/memory-ports.ts`) are per
> serverless instance on Vercel.

## Security

See [`SECURITY.md`](SECURITY.md) for the threat model, CSP/Trusted Types policy,
prompt boundary, and vulnerability reporting instructions, or inspect
[`public/.well-known/security.txt`](public/.well-known/security.txt).

## Roadmap

- Multi-language UI and localized health guidance beyond English.
- Optional Durable Object rate limiter for globally strict cross-POP
  enforcement.
- Historical AQI trend comparison and automated Lighthouse CI budget checks.

## Contributing

1. Fork the repository and create a feature branch.
2. Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`,
   `fix:`, `chore:`, etc.) — enforced by `commitlint` and `husky`.
3. Ensure `npm run check` and `npm audit` pass with 100% coverage before opening
   a pull request.

## License & Credits

MIT License — see [`LICENSE`](LICENSE).

### Credits

**BreathePure** is based on **Clean Air**, originally created by **Udit Jain**.
All original MIT copyright and attribution notices are preserved in
[`LICENSE`](LICENSE).
