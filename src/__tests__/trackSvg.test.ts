import { describe, expect, it } from '@jest/globals';
import { trackSvg } from '../map/track';

describe('trackSvg', () => {
  it('returns null without a drawable track', () => {
    expect(trackSvg([], 100, 100)).toBeNull();
    expect(trackSvg([[{ lat: 0, lon: 0 }]], 100, 100)).toBeNull();
  });

  it('fits a west-east line across the box, centred vertically', () => {
    const r = trackSvg([[{ lat: 0, lon: 0 }, { lat: 0, lon: 0.01 }]], 200, 100, 10)!;
    expect(r.start).toEqual([10, 50]);
    expect(r.end).toEqual([190, 50]);
    expect(r.paths[0]).toBe('M10 50L190 50');
  });

  it('puts north at the top', () => {
    const r = trackSvg([[{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }]], 100, 100)!;
    expect(r.start[1]).toBeGreaterThan(r.end[1]);
  });

  it('keeps GPS gaps as separate paths', () => {
    const a = [{ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }];
    const b = [{ lat: 0, lon: 0.002 }, { lat: 0, lon: 0.003 }];
    expect(trackSvg([a, b], 100, 100)!.paths).toHaveLength(2);
  });
});
