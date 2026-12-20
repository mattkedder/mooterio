import { describe, expect, it } from '@jest/globals';
import type { Fix } from '../domain/types';
import { cleanMaxSpeed } from '../metrics/clean';

// Riding east at `mps`, one fix per second; ~111,320 m per degree of longitude at the equator.
const ride = (secs: number, mps: (t: number) => number, jump?: number): Fix[] => {
  let lon = 0;
  return Array.from({ length: secs }, (_, t) => {
    lon += mps(t) / 111_320;
    return { ts: t * 1000, lat: 0, lon: lon + (t === jump ? 0.003 : 0), accuracy: 5, speed: null, altitude: null };
  });
};

describe('cleanMaxSpeed', () => {
  it('measures a steady speed', () => {
    expect(cleanMaxSpeed([ride(120, () => 5)])).toBeCloseTo(5, 1);
  });
  it('ignores a single GPS jump', () => {
    expect(cleanMaxSpeed([ride(120, () => 5, 60)])).toBeLessThan(6);
  });
  it('keeps a real sustained sprint', () => {
    expect(cleanMaxSpeed([ride(180, (t) => (t >= 60 && t < 120 ? 12 : 5))])).toBeGreaterThan(11);
  });
});
