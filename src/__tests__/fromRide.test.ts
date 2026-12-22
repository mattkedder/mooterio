import { describe, expect, it, jest } from '@jest/globals';
import { elevationOf } from '../metrics/elevation';
import { rideToRoute } from '../route/fromRide';
import { navigate, prepareRoute } from '../route/route';
import { SAMPLE_TRACK } from '../sample/sampleRide';

jest.mock('../db/rides', () => ({}));

const M = 1 / 111_195;
const pt = (x: number, y: number, speed = 5, altitude = 40) => ({ lat: -6.3 + y * M, lon: 106.6 + x * M, speed, altitude });
/** Repeatable noise, about ±size. */
const wobble = (i: number, size: number) => (Math.sin(i * 12.9898) + Math.sin(i * 4.1414)) * (size / 2);

describe('rideToRoute', () => {
  it('straight, wobbly road with a long stop, then one right turn: exactly one turn', () => {
    const track = [];
    for (let i = 0; i < 100; i++) track.push(pt(wobble(i, 3), i * 5));
    for (let i = 0; i < 120; i++) track.push(pt(wobble(i, 12), 500 + wobble(i + 50, 12), 0.2)); // traffic light
    for (let i = 0; i < 100; i++) track.push(pt(wobble(i, 3), 500 + i * 5));
    for (let i = 1; i < 100; i++) track.push(pt(i * 5, 1000 + wobble(i, 3)));
    const r = prepareRoute(rideToRoute([track])!.points);
    expect(r.turns.map((t) => t.kind)).toEqual(['right', 'arrive']);
    expect(Math.abs(r.lengthM - 1495)).toBeLessThan(30);
  });

  it('real-length ride: same length and climb, and every recorded point is on the route', () => {
    const route = prepareRoute(rideToRoute(SAMPLE_TRACK)!.points);
    const recorded = prepareRoute(SAMPLE_TRACK.flat());
    expect(Math.abs(route.lengthM / recorded.lengthM - 1)).toBeLessThan(0.03);
    let along: number | null = null;
    let worst = 0;
    for (const p of SAMPLE_TRACK.flat()) {
      const nav = navigate(route, p, along);
      along = nav.alongM;
      worst = Math.max(worst, nav.offM);
    }
    expect(worst).toBeLessThan(20);
    expect(route.lengthM - along!).toBeLessThan(30);
    const a = elevationOf(SAMPLE_TRACK, 'gps')!.summary.gainM;
    const b = elevationOf([route.points], 'map')!.summary.gainM;
    expect(Math.abs(a - b)).toBeLessThan(Math.max(15, a * 0.2));
  });

  it('reports a missing part, not a short pause', () => {
    const leg = (y0: number) => Array.from({ length: 50 }, (_, i) => pt(0, y0 + i * 5));
    expect(rideToRoute([leg(0), leg(260)])!.gapM).toBe(0);
    expect(rideToRoute([leg(0), leg(1245)])!.gapM).toBeCloseTo(1000, -1);
  });

  it('too short, empty, or without heights', () => {
    expect(rideToRoute([])).toBeNull();
    expect(rideToRoute([[pt(0, 0), pt(0, 1)]])).toBeNull();
    const flat = [{ lat: -6.3, lon: 106.6 }, { lat: -6.301, lon: 106.6 }];
    expect(rideToRoute([flat])!.points[0]).toEqual(flat[0]);
  });

  it('a 6 hour ride is quick to convert', () => {
    const track = Array.from({ length: 21_600 }, (_, i) => pt(i * 5 + wobble(i, 3), 800 * Math.sin(i / 200)));
    const t = Date.now();
    rideToRoute([track]);
    expect(Date.now() - t).toBeLessThan(1500);
  });
});
