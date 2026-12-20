import { describe, expect, it } from '@jest/globals';
import { endpointsGeoJSON, thin, trackBounds, trackGeoJSON } from '../map/track';

// ~11 m per 0.0001° latitude
const line = (n: number, step = 0.0001) => Array.from({ length: n }, (_, i) => ({ lat: -6.2 + i * step, lon: 106.8 }));

describe('track', () => {
  it('thins close points but keeps first and last', () => {
    const dense = line(101, 0.00001); // ~1.1 m apart, ~111 m long
    const out = thin(dense, 5);
    expect(out[0]).toBe(dense[0]);
    expect(out[out.length - 1]).toBe(dense[100]);
    expect(out.length).toBeLessThan(30);
    expect(out.length).toBeGreaterThan(15);
  });

  it('makes one line per segment and skips tiny segments', () => {
    const fc = trackGeoJSON([line(5), [line(1)[0]], line(3)]);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry.coordinates).toHaveLength(2);
    expect(fc.features[0].geometry.coordinates[0][0]).toEqual([106.8, -6.2]);
  });

  it('is empty without points', () => {
    expect(trackGeoJSON([]).features).toHaveLength(0);
    expect(endpointsGeoJSON([[]]).features).toHaveLength(0);
    expect(trackBounds([])).toBeNull();
  });

  it('marks start and end across segments', () => {
    const a = line(3);
    const b = line(3).map((p) => ({ ...p, lon: 106.9 }));
    const fc = endpointsGeoJSON([a, b]);
    expect(fc.features.map((f) => f.properties?.kind)).toEqual(['start', 'end']);
    expect(fc.features[1].geometry.coordinates).toEqual([106.9, b[2].lat]);
  });

  it('bounds cover the track with a minimum size', () => {
    const [w, s, e, n] = trackBounds([line(50)])!;
    expect(w).toBeLessThan(106.8);
    expect(e).toBeGreaterThan(106.8);
    expect(s).toBeCloseTo(-6.2);
    expect(n).toBeCloseTo(-6.2 + 49 * 0.0001);
  });
});
