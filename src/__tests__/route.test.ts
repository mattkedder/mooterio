import { describe, expect, it } from '@jest/globals';
import { isOffRoute, navigate, parseGpx, prepareRoute, type LatLon } from '../route/route';

// ~111 m per 0.001° latitude; near the equator longitude is about the same.
const north = (from: LatLon, n: number, step = 0.0002) =>
  Array.from({ length: n }, (_, i) => ({ lat: from.lat + (i + 1) * step, lon: from.lon }));
const east = (from: LatLon, n: number, step = 0.0002) =>
  Array.from({ length: n }, (_, i) => ({ lat: from.lat, lon: from.lon + (i + 1) * step }));
const west = (from: LatLon, n: number, step = 0.0002) =>
  Array.from({ length: n }, (_, i) => ({ lat: from.lat, lon: from.lon - (i + 1) * step }));

const start = { lat: -6.2, lon: 106.8 };
// north ~222 m, then right (east) ~222 m
const legA = [start, ...north(start, 10)];
const lShape = [...legA, ...east(legA[legA.length - 1], 10)];

describe('parseGpx', () => {
  it('reads track points and name', () => {
    const gpx = `<?xml version="1.0"?><gpx><trk><name>Pagi &amp; Kopi</name><trkseg>
      <trkpt lat="-6.2" lon="106.8"><ele>10</ele></trkpt>
      <trkpt lon='106.801' lat='-6.201'/>
    </trkseg></trk></gpx>`;
    const r = parseGpx(gpx);
    expect(r.name).toBe('Pagi & Kopi');
    expect(r.points).toEqual([{ lat: -6.2, lon: 106.8, ele: 10 }, { lat: -6.201, lon: 106.801 }]);
  });

  it('falls back to route points', () => {
    const r = parseGpx('<gpx><rte><rtept lat="1" lon="2"/><rtept lat="1.1" lon="2"/></rte></gpx>');
    expect(r.points).toHaveLength(2);
    expect(r.name).toBeNull();
  });
});

describe('prepareRoute', () => {
  it('measures length and finds one right turn then arrive', () => {
    const r = prepareRoute(lShape);
    expect(r.lengthM).toBeGreaterThan(430);
    expect(r.lengthM).toBeLessThan(460);
    expect(r.turns.map((t) => t.kind)).toEqual(['right', 'arrive']);
    expect(r.turns[0].atM).toBeGreaterThan(210);
    expect(r.turns[0].atM).toBeLessThan(235);
  });

  it('sees a left turn', () => {
    const r = prepareRoute([...legA, ...west(legA[legA.length - 1], 10)]);
    expect(r.turns[0].kind).toBe('left');
  });

  it('ignores a straight road with GPS wiggle', () => {
    const wiggly = north(start, 30).map((p, i) => ({ ...p, lon: p.lon + (i % 2 ? 0.00001 : -0.00001) }));
    expect(prepareRoute(wiggly).turns.map((t) => t.kind)).toEqual(['arrive']);
  });
});

describe('navigate', () => {
  const r = prepareRoute(lShape);

  it('reports distance to the next turn while on the first leg', () => {
    const pos = { lat: start.lat + 0.0005, lon: start.lon + 0.00005 }; // ~55 m along, ~5 m to the side
    const n = navigate(r, pos, null);
    expect(n.offM).toBeLessThan(8);
    expect(n.alongM).toBeGreaterThan(50);
    expect(n.next?.kind).toBe('right');
    expect(n.toNextM).toBeGreaterThan(150);
    expect(n.toNextM).toBeLessThan(180);
  });

  it('after the turn the next instruction is arrive', () => {
    const corner = legA[legA.length - 1];
    const n = navigate(r, { lat: corner.lat, lon: corner.lon + 0.001 }, 220);
    expect(n.next?.kind).toBe('arrive');
    expect(n.remainingM).toBeGreaterThan(100);
    expect(n.remainingM).toBeLessThan(120);
  });

  it('measures how far off the route the rider is', () => {
    const n = navigate(r, { lat: start.lat + 0.001, lon: start.lon - 0.001 }, null);
    expect(n.offM).toBeGreaterThan(100);
  });

  it('off-route has hysteresis', () => {
    expect(isOffRoute(40, false)).toBe(false);
    expect(isOffRoute(60, false)).toBe(true);
    expect(isOffRoute(40, true)).toBe(true);
    expect(isOffRoute(20, true)).toBe(false);
  });
});
