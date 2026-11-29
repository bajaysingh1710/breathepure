/**
 * Tests for startup environment variable validation with Zod.
 */
import { expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env';

it('accepts omitted optional secrets and non-empty strings', () => {
  expect(parseEnv({})).toEqual({});
  expect(parseEnv({ NVIDIA_API_KEY: 'nvapi-test-key' })).toEqual({
    NVIDIA_API_KEY: 'nvapi-test-key',
  });
});

it('normalises an empty NVIDIA_API_KEY to undefined', () => {
  expect(parseEnv({ NVIDIA_API_KEY: '' })).toEqual({ NVIDIA_API_KEY: undefined });
});
