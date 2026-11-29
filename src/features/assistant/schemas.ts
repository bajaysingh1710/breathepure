/**
 * Shapes of the assistant's wording: what every model is asked for and held to
 * (also given to Workers AI as JSON Schema), and what a cached narrative must
 * still look like. The checks beyond shape are ./reply-checks.ts.
 */
import * as z from 'zod';
import type { Narrative } from './types';

/** Fact ids cited by a statement in the model's reply. */
const factIds = z.array(z.string().min(1).max(60)).min(1).max(10);

/** The reply shape the model is asked for, and held to. */
export const narrativeReply = z.strictObject({
  summary: z.strictObject({ text: z.string().trim().min(20).max(600), factIds }),
  explanations: z
    .array(
      z.strictObject({
        id: z.string().max(60),
        text: z.string().trim().min(20).max(500),
        factIds,
      }),
    )
    .min(1)
    .max(20),
  encouragement: z.strictObject({
    text: z.string().trim().min(5).max(300),
    factIds: z.array(z.string().min(1).max(60)).max(5),
  }),
});
/** A reply that matched the shape. */
export type NarrativeReply = z.infer<typeof narrativeReply>;

/** The same shape as JSON Schema, for constrained decoding on Workers AI. */
export const NARRATIVE_JSON_SCHEMA: object = z.toJSONSchema(narrativeReply);

/** The shape of a {@link Narrative}, for values read back from the cache. */
export const narrativeSchema: z.ZodType<Narrative> = z.strictObject({
  source: z.enum(['model', 'rules']),
  summary: z.string(),
  explanations: z.record(z.string(), z.string()),
  encouragement: z.string(),
});
