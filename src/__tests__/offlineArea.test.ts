import { describe, expect, it } from '@jest/globals';
import { boundsAround, MAX_TILES, offlineParts, tileCount } from '../map/offlineArea';
import bright from '../map/styles/bright.json';
import dark from '../map/styles/dark.json';

const line = (km: number, n = 400) =>
  Array.from({ length: n }, (_, i) => ({ lat: -6.3 + ((i / n) * km) / 157, lon: 106.6 + ((i / n) * km) / 157 }));

describe('offline map area', () => {
  it('keeps a margin around the route', () => {
    const [w, s, e, n] = boundsAround([{ lat: -6.3, lon: 106.6 }]);
    expect((n - s) * 111_320).toBeCloseTo(1600, -1);
    expect(w).toBeLessThan(106.6);
    expect(e).toBeGreaterThan(106.6);
  });

  it('counts tiles like the 20 km BSD area', () => {
    expect(tileCount([106.55, -6.4, 106.73, -6.22])).toBe(132);
  });

  it('saves a normal ride as one part and splits a long one', () => {
    expect(offlineParts(line(20))).toHaveLength(1);
    const parts = offlineParts(line(150));
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(tileCount(p)).toBeLessThanOrEqual(MAX_TILES);
  });

  it('covers every point of a split route', () => {
    const pts = line(150);
    const parts = offlineParts(pts);
    expect(pts.every((q) => parts.some(([w, s, e, n]) => q.lon >= w && q.lon <= e && q.lat >= s && q.lat <= n))).toBe(true);
  });
});

describe('bundled map styles', () => {
  it.each([['dark', dark], ['bright', bright]])('%s uses the permanent tile address and one font', (_, style) => {
    expect(style.sources.openmaptiles.tiles).toEqual(['https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf']);
    const fonts = new Set(
      (style.layers as { layout?: Record<string, unknown> }[]).flatMap((l) => (l.layout?.['text-font'] as string[]) ?? []),
    );
    expect([...fonts]).toEqual(['Noto Sans Regular']);
  });
});
