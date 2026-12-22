import { describe, expect, it, jest } from '@jest/globals';
import { elevationOf, rawProfile } from '../metrics/elevation';
import { SAMPLE_RIDE, SAMPLE_TRACK } from '../sample/sampleRide';

jest.mock('../db/rides', () => ({}));

describe('sample ride', () => {
  it('has a distance that matches its track', () => {
    const p = rawProfile(SAMPLE_TRACK);
    expect(Math.abs(p[p.length - 1].distM - SAMPLE_RIDE.distanceM)).toBeLessThan(50);
  });

  it('has believable speed, climb and order', () => {
    const kmh = (SAMPLE_RIDE.distanceM / SAMPLE_RIDE.movingMs) * 3600;
    expect(kmh).toBeGreaterThan(15);
    expect(kmh).toBeLessThan(SAMPLE_RIDE.maxSpeedMps * 3.6);
    expect(elevationOf(SAMPLE_TRACK, 'gps')!.summary.gainM).toBeGreaterThan(50);
    const ts = SAMPLE_TRACK[0].map((x) => x.ts);
    expect(ts.every((t, i) => i === 0 || t > ts[i - 1])).toBe(true);
  });
});
