/**
 * Tests for the air-quality lookup: a place and its air from the two ports,
 * overall 8s deadline falling back to typical air, and 404 on unknown places.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { LOOKUP_DEADLINE_MS } from '../../../src/config/runtime';
import { lookupAir } from '../../../src/features/air-quality/service';
import {
  brokenAir,
  emptyGeocoder,
  foundGeocoder,
  recordingLogger,
  smogAir,
} from '../../support/fakes';
import { DELHI, SMOG } from '../../support/fixtures';

afterEach(() => {
  vi.useRealTimers();
});

it('resolves the place, reads the air, and logs step timings', async () => {
  const logger = recordingLogger();
  const located = await lookupAir({ geocoder: foundGeocoder, air: smogAir, logger }, 'Delhi');
  expect(located).toEqual({ place: DELHI, air: SMOG });
  expect(logger.entries[0]?.event).toBe('air_lookup_timing');
  expect(logger.entries[0]?.detail['fallback']).toBe(false);
});

it('refuses with 404 against the place field when nothing matches', async () => {
  const lookup = lookupAir({ geocoder: emptyGeocoder, air: smogAir }, 'Atlantis');
  await expect(lookup).rejects.toMatchObject({
    status: 404,
    code: 'place_not_found',
    issues: [{ field: 'place' }],
  });
});

it('lets a failing provider reject, for a fallback decorator to catch', async () => {
  const lookup = lookupAir({ geocoder: foundGeocoder, air: brokenAir }, 'Delhi');
  await expect(lookup).rejects.toThrow('air down');
});

it('returns offline-fallback within the 8s deadline when upstream hangs', async () => {
  vi.useFakeTimers();
  const logger = recordingLogger();
  const hung = { find: () => new Promise<null>(() => undefined) };
  const promise = lookupAir({ geocoder: hung, air: smogAir, logger }, 'Delhi');
  await vi.advanceTimersByTimeAsync(LOOKUP_DEADLINE_MS);
  const located = await promise;
  expect(located.place.name).toBe('Delhi');
  expect(located.air.status).toBe('offline-fallback');
  expect(logger.entries.map((e) => e.event)).toEqual(['air_lookup_deadline', 'air_lookup_timing']);
});

it('refuses with 404 on deadline fallback when the place is not a built-in city', async () => {
  vi.useFakeTimers();
  const hung = { find: () => new Promise<null>(() => undefined) };
  const promise = lookupAir({ geocoder: hung, air: smogAir }, 'Atlantis');
  const caught = promise.catch((e: unknown) => e);
  await vi.advanceTimersByTimeAsync(LOOKUP_DEADLINE_MS);
  expect(await caught).toMatchObject({ status: 404, code: 'place_not_found' });
});
