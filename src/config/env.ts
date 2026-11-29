/**
 * The Worker's bindings, as `wrangler types` generates them from wrangler.jsonc,
 * plus Zod validation for environment secrets at startup.
 */
import * as z from 'zod';

/** The generated binding types. */
export type Env = Cloudflare.Env;

const envVarsSchema = z.object({
  NVIDIA_API_KEY: z
    .string()
    .transform((s) => (s.trim() === '' ? undefined : s))
    .optional(),
});

/** Validate environment variables/secrets at Worker startup, normalising empty strings to undefined. */
export function parseEnv(raw: { NVIDIA_API_KEY?: string | undefined }): {
  NVIDIA_API_KEY?: string | undefined;
} {
  return envVarsSchema.parse(raw);
}
