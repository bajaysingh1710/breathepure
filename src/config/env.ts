/**
 * The Worker's bindings, as `wrangler types` generates them from wrangler.jsonc,
 * plus Zod validation for environment secrets at startup.
 */
import * as z from 'zod';

/** The generated binding types. */
export type Env = Cloudflare.Env;

const optionalTrimmed = z
  .string()
  .transform((s) => (s.trim() === '' ? undefined : s.trim()))
  .optional();

const envVarsSchema = z.object({
  NVIDIA_API_KEY: optionalTrimmed,
  KV_REST_API_URL: optionalTrimmed,
  KV_REST_API_TOKEN: optionalTrimmed,
  UPSTASH_REDIS_REST_URL: optionalTrimmed,
  UPSTASH_REDIS_REST_TOKEN: optionalTrimmed,
});

/** Validated environment variables. */
export type ParsedEnv = z.infer<typeof envVarsSchema>;

/** Validate environment variables/secrets at startup, normalising empty strings to undefined. */
export function parseEnv(raw: {
  NVIDIA_API_KEY?: string | undefined;
  KV_REST_API_URL?: string | undefined;
  KV_REST_API_TOKEN?: string | undefined;
  UPSTASH_REDIS_REST_URL?: string | undefined;
  UPSTASH_REDIS_REST_TOKEN?: string | undefined;
}): ParsedEnv {
  return envVarsSchema.parse(raw);
}
