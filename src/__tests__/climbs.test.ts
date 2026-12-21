import { describe, expect, it } from '@jest/globals';
import {
  climbCategory,
  eleAt,
  findClimbs,
  gradeBand,
  gradeBreakdown,
  gradeLines,
  positionAt,
  trackByDistance,
  withGrade,
} from '../metrics/climbs';
import { elevationOf } from '../metrics/elevation';

/** Profile every 20 m from a function of distance. */
const profile = (lengthM: number, ele: (d: number) => number) =>
  Array.from({ length: Math.floor(lengthM / 20) + 1 }, (_, i) => ({ distM: i * 20, eleM: ele(i * 20) }));

describe('gradient', () => {
  it('bands by steepness', () => {
    expect([2, 5, 8, 12, -9].map(gradeBand)).toEqual([0, 1, 2, 3, 0]);
  });

  it('interpolates elevation and measures a steady 6% slope', () => {
    const p = profile(2000, (d) => 100 + d * 0.06);
    expect(eleAt(p, 30)).toBeCloseTo(101.8);
    const g = withGrade(p);
    expect(g[50].grade).toBeCloseTo(6);
    // Ends use a shorter stretch but stay correct.
    expect(g[0].grade).toBeCloseTo(6);
  });

  it('caps silly gradients from GPS glitches', () => {
    const p = [{ distM: 0, eleM: 0 }, { distM: 10, eleM: 50 }, { distM: 20, eleM: 50 }];
    expect(Math.max(...withGrade(p).map((q) => q.grade))).toBe(30);
  });
});

describe('climbs', () => {
  it('finds two separate climbs on a flat ride', () => {
    // flat 1 km, 2 km at 5% (+100 m), flat/down 3 km, 1 km at 8% (+80 m), flat
    const ele = (d: number) => {
      if (d < 1000) return 100;
      if (d < 3000) return 100 + (d - 1000) * 0.05;
      if (d < 6000) return 200 - (d - 3000) * 0.02;
      if (d < 7000) return 140 + (d - 6000) * 0.08;
      return 220;
    };
    const c = findClimbs(withGrade(profile(9000, ele)));
    expect(c).toHaveLength(2);
    expect(c[0].gainM).toBeCloseTo(100, 0);
    expect(c[0].lengthM).toBeGreaterThan(1900);
    expect(c[0].avgGrade).toBeCloseTo(5, 0);
    expect(c[1].gainM).toBeCloseTo(80, 0);
    expect(c[1].maxGrade).toBeGreaterThan(7);
    expect(c[1].category).toBe('4'); // 1000 m × 8% = 8000
  });

  it('keeps a climb going through a short dip', () => {
    // +40 m, dip 5 m, +40 m: one climb
    const ele = (d: number) => (d < 800 ? d * 0.05 : d < 900 ? 40 - (d - 800) * 0.05 : 35 + (d - 900) * 0.05);
    const c = findClimbs(withGrade(profile(1800, ele)));
    expect(c).toHaveLength(1);
    expect(c[0].gainM).toBeCloseTo(80, 0);
  });

  it('ignores gentle drags and tiny bumps', () => {
    expect(findClimbs(withGrade(profile(5000, (d) => d * 0.015)))).toHaveLength(0); // 1.5%
    expect(findClimbs(withGrade(profile(400, (d) => d * 0.04)))).toHaveLength(0); // +16 m
  });

  it('categorises by length × gradient', () => {
    expect(climbCategory(500, 5)).toBeNull();
    expect(climbCategory(2000, 5)).toBe('4');
    expect(climbCategory(5000, 7)).toBe('2');
    expect(climbCategory(12000, 7)).toBe('HC');
  });
});

describe('breakdown', () => {
  it('splits distance into up, flat and down', () => {
    const ele = (d: number) => (d < 1000 ? d * 0.06 : d < 2000 ? 60 : 60 - (d - 2000) * 0.05);
    const b = gradeBreakdown(withGrade(profile(3000, ele)));
    expect(b.upM).toBeGreaterThan(850);
    expect(b.flatM).toBeGreaterThan(850);
    expect(b.downM).toBeGreaterThan(850);
    expect(b.bands[1]).toBeGreaterThan(800);
    expect(b.maxGrade).toBeCloseTo(6, 0);
  });
});

describe('position along the track', () => {
  const seg = Array.from({ length: 101 }, (_, i) => ({ lat: -6.2 + i * 0.0002, lon: 106.8 })); // ~2.2 km north

  it('finds the point at a distance', () => {
    const t = trackByDistance([seg]);
    const p = positionAt(t, t[t.length - 1].distM / 2)!;
    expect(p.lat).toBeCloseTo(-6.19, 3);
    expect(positionAt([], 10)).toBeNull();
  });

  it('colours the track by gradient band', () => {
    const t = trackByDistance([seg]);
    const p = withGrade(profile(2300, (d) => (d < 1000 ? 0 : (d - 1000) * 0.08)));
    const lines = gradeLines(t, p);
    expect(lines.map((l) => l.band)).toEqual([0, 2]);
    expect(lines[0].points.length).toBeGreaterThan(2);
  });
});

describe('elevationOf detail', () => {
  it('returns chart points with gradient, climbs and breakdown', () => {
    const pts = Array.from({ length: 200 }, (_, i) => ({ lat: -6.2 + i * 0.0002, lon: 106.8, ele: i < 100 ? 100 + i * 1.2 : 220 }));
    const e = elevationOf([pts], 'map')!;
    expect(e.chart.length).toBeGreaterThan(50);
    expect(e.chart.some((q) => q.grade > 4)).toBe(true);
    expect(e.climbs).toHaveLength(1);
    expect(e.breakdown.upM).toBeGreaterThan(1500);
  });
});
