/**
 * Minimal fetch-based Redis REST client (Vercel KV / Upstash Redis) with a
 * tight timeout so multi-instance serverless adapters stay small and focused.
 */
import * as z from 'zod';
import type { HttpPost } from './ports';
import { withTimeout } from './timeout';

/** Connection settings for a Redis REST endpoint (Vercel KV or Upstash). */
export interface RedisConfig {
  url: string;
  token: string;
}

const REDIS_TIMEOUT_MS = 1500;
const replySchema = z.object({ result: z.unknown().optional(), error: z.string().optional() });
const pipelineSchema = z.array(replySchema);
const defaultPost: HttpPost = (url, init) => fetch(url, { method: 'POST', ...init });

/** Resolve Redis REST credentials from Vercel KV or Upstash env vars, if both url & token are set. */
export function resolveRedisConfig(env: {
  KV_REST_API_URL?: string | undefined;
  KV_REST_API_TOKEN?: string | undefined;
  UPSTASH_REDIS_REST_URL?: string | undefined;
  UPSTASH_REDIS_REST_TOKEN?: string | undefined;
}): RedisConfig | undefined {
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return undefined;
  return { url: url.replace(/\/+$/, ''), token };
}

async function redisPost(
  { config, post = defaultPost }: { config: RedisConfig; post?: HttpPost },
  path: string,
  body: unknown,
): Promise<unknown> {
  const res = await withTimeout(
    (signal) =>
      post(`${config.url}${path}`, {
        signal,
        headers: {
          authorization: `Bearer ${config.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
    REDIS_TIMEOUT_MS,
  );
  if (!res.ok) throw new Error(`redis status ${res.status}`);
  return res.json();
}

/** Execute a single Redis REST command. */
export async function redisCommand(
  config: RedisConfig,
  command: readonly (string | number)[],
  post?: HttpPost,
): Promise<unknown> {
  const opts = post ? { config, post } : { config };
  const parsed = replySchema.parse(await redisPost(opts, '', command));
  if (parsed.error) throw new Error(parsed.error);
  return parsed.result;
}

/** Execute a Redis REST pipeline and return parsed row replies. */
export async function redisPipeline(
  config: RedisConfig,
  commands: readonly (readonly (string | number)[])[],
  post?: HttpPost,
): Promise<z.infer<typeof pipelineSchema>> {
  const opts = post ? { config, post } : { config };
  return pipelineSchema.parse(await redisPost(opts, '/pipeline', commands));
}
