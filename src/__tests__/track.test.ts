import { describe, expect, it } from '@jest/globals';
import { emptyLiveTrack, endpointsGeoJSON, extendLiveTrack, thin, trackBounds, trackGeoJSON } from '../map/track';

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

describe('live track', () => {
  const row = (id: number, segmentId: number) => ({ id, segmentId, lat: -6.2 + id * 0.0001, lon: 106.8 });

  it('starts a line per segment and remembers where to read next', () => {
    const t = extendLiveTrack(emptyLiveTrack<ReturnType<typeof row>>(), [row(1, 7), row(2, 7), row(3, 8)]);
    expect(t.segments.map((seg) => seg.map((r) => r.id))).toEqual([[1, 2], [3]]);
    expect(t.lastId).toBe(3);
    expect(t.lastSegmentId).toBe(8);
  });

  it('adds new points to the open line without touching the earlier track', () => {
    const before = extendLiveTrack(emptyLiveTrack<ReturnType<typeof row>>(), [row(1, 7), row(2, 7)]);
    const after = extendLiveTrack(before, [row(3, 7), row(4, 9)]);
    expect(after.segments.map((seg) => seg.map((r) => r.id))).toEqual([[1, 2, 3], [4]]);
    expect(before.segments.map((seg) => seg.map((r) => r.id))).toEqual([[1, 2]]);
    expect(after.segments).not.toBe(before.segments); // the map sees a change
  });

  it('returns the same track when nothing is new, so the map is left alone', () => {
    const t = extendLiveTrack(emptyLiveTrack<ReturnType<typeof row>>(), [row(1, 7)]);
    expect(extendLiveTrack(t, [])).toBe(t);
  });
});
