# BreathePure Deployment Guide

## Environment Variables

| Variable                   | Required | Platform            | Purpose                                                                                                                  |
| -------------------------- | -------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `NVIDIA_API_KEY`           | Optional | Cloudflare & Vercel | Enables NVIDIA NIM as primary assistant LLM; without it, Cloudflare uses Workers AI and Vercel uses `rulePlanGenerator`. |
| `KV_REST_API_URL`          | Optional | Vercel              | Vercel KV / Upstash Redis REST endpoint for shared cache & rate limiting across serverless instances.                    |
| `KV_REST_API_TOKEN`        | Optional | Vercel              | Bearer token for `KV_REST_API_URL`.                                                                                      |
| `UPSTASH_REDIS_REST_URL`   | Optional | Vercel              | Alternative Upstash Redis REST URL if `KV_REST_API_URL` is not used.                                                     |
| `UPSTASH_REDIS_REST_TOKEN` | Optional | Vercel              | Bearer token for `UPSTASH_REDIS_REST_URL`.                                                                               |

## Vercel Deployment

- **Repository:** `https://github.com/bajaysingh1710/breathepure`
- **Build Command:** `npm run build` (generates static assets in `public/` and
  bundles `server/vercel.ts` → `api/index.js`)
- **Output Directory:** `public`
- **Function Config:** `vercel.json` sets `api/index.js` `maxDuration: 45`,
  rewrites `/api/(.*)` to `/api/index`, and applies CSP/security headers.

### Verification Steps After Deploy

1. `GET /api/health` → `200 { "status": "ok", "service": "breathepure", ... }`
2. `GET /api/health?deep=1` → `200` with `geocode` and `air` check durations.
3. Submit a clean-air plan in the UI (e.g. `Delhi`) and confirm `POST /api/plan`
   and `POST /api/assistant` return `200` with `x-request-id`.

## Cloudflare Workers Deployment

```bash
npx wrangler login
npx wrangler secret put NVIDIA_API_KEY   # optional
npm run deploy
```
