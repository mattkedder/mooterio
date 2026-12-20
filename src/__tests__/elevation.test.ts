import { describe, expect, it } from '@jest/globals';
import { downsample, elevationOf, medianFilter, rawProfile, smooth, summarize } from '../metrics/elevation';

// points ~22 m apart going north
const pts = (eles: (number | null)[]) => eles.map((e, i) => ({ lat: -6.2 + i * 0.0002, lon: 106.8, altitude: e }));

describe('elevation', () => {
  it('builds a profile by distance and skips missing altitude', () => {
    const p = rawProfile([pts([10, null, 12])]);
    expect(p).toHaveLength(2);
    expect(p[1].distM).toBeGreaterThan(40);
    expect(p[1].eleM).toBe(12);
  });

  it('counts climb and descent with a threshold', () => {
    const p = rawProfile([pts([100, 101, 100, 101, 110, 120, 115, 105])]);
    const s = summarize(p, 3)!;
    expect(s.gainM).toBe(20);
    expect(s.lossM).toBe(15);
    expect(s.minM).toBe(100);
    expect(s.maxM).toBe(120);
  });

  it('smoothing removes GPS jitter', () => {
    const jitter = Array.from({ length: 60 }, (_, i) => 50 + (i % 2 ? 6 : -6));
    const raw = rawProfile([pts(jitter)]);
    expect(summarize(raw, 4)!.gainM).toBeGreaterThan(100);
    expect(summarize(smooth(raw, 60), 4)!.gainM).toBeLessThan(5);
  });

  it('downsamples long profiles', () => {
    const p = rawProfile([pts(Array.from({ length: 1000 }, (_, i) => i))]);
    const d = downsample(p, 100);
    expect(d.length).toBeLessThanOrEqual(100);
    expect(d[0].eleM).toBeLessThan(d[d.length - 1].eleM);
  });

  it('returns null without altitude', () => {
    expect(elevationOf([pts([null, null, null])], 'gps')).toBeNull();
    expect(elevationOf([pts([1, 2, 30])], 'map')).toBeNull(); // ~44 m: too short
    expect(elevationOf([pts([1, 2, 30, 31, 32, 33, 40])], 'map')?.summary.gainM).toBeGreaterThan(0);
  });
});

describe('medianFilter', () => {
  it('removes a short altitude dip', () => {
    const profile = Array.from({ length: 101 }, (_, i) => ({ distM: i * 20, eleM: i >= 48 && i <= 52 ? 50 : 90 }));
    const out = medianFilter(profile, 300);
    expect(Math.min(...out.map((p) => p.eleM))).toBe(90);
  });
});

describe('elevationOf performance', () => {
  it('stays fast with a long stop (many fixes at one place)', () => {
    const moving = Array.from({ length: 3000 }, (_, i) => ({ lat: 0, lon: i * 0.00005, altitude: 80 }));
    const stop = Array.from({ length: 20000 }, () => ({ lat: 0, lon: 0.15, altitude: 80 }));
    const t0 = Date.now();
    expect(elevationOf([[...moving, ...stop, ...moving.map((p) => ({ ...p, lon: p.lon + 0.15 }))]], 'gps')).not.toBeNull();
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
