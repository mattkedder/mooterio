import { describe, expect, it } from '@jest/globals';
import {
  areaKey,
  computeProgress,
  footprint,
  journeyOf,
  levelOf,
  maxSquare,
  tierOf,
  type RideFootprint,
} from '../explore/engine';
import { squaresBounds, squaresGeoJSON } from '../map/squares';

const DAY = 86_400_000;
const NOON = Date.UTC(2026, 0, 5, 5); // a Monday, 12:00 in Jakarta
const ride = (id: number, at: number, tiles: string[], distanceM = 5000): RideFootprint => ({ rideId: id, startedAt: at, distanceM, tiles });
/** A w×h block of squares starting at (y, x). */
const block = (y: number, x: number, w: number, h = w) =>
  Array.from({ length: w * h }, (_, i) => `${y + Math.floor(i / w)}:${x + (i % w)}`);

describe('grid', () => {
  it('footprint collects squares anywhere in the world', () => {
    const f = footprint({ id: 1, startedAt: 0, distanceM: 2000 }, [[{ lat: 48.8566, lon: 2.3522 }, { lat: 48.8566, lon: 2.3622 }]]);
    expect(f.tiles.length).toBe(2); // squares touched by recorded points
  });
  it('groups 10×10 squares into an area, with negative coordinates', () => {
    expect(areaKey('-1263:21330')).toBe('-127:2133');
    expect(areaKey('-1270:21339')).toBe('-127:2133');
  });
  it('finds the largest solid square', () => {
    const tiles = [...block(0, 0, 4), '10:10', '0:4', '1:4'];
    expect(maxSquare(tiles)).toEqual({ size: 4, y: 0, x: 0 });
    expect(maxSquare([]).size).toBe(0);
    // A ring has a hole: no 3×3.
    expect(maxSquare(block(0, 0, 3).filter((t) => t !== '1:1')).size).toBe(1);
  });
  it('is fast for many squares', () => {
    const t0 = Date.now();
    maxSquare(block(0, 0, 100, 100));
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

describe('levels and journey', () => {
  it('keeps the first thresholds and never ends', () => {
    expect(levelOf(0).n).toBe(1);
    expect(levelOf(50).n).toBe(2);
    expect(levelOf(149).n).toBe(2);
    expect(levelOf(500).name).toBe('Regional Explorer');
    expect(levelOf(1_000_000).n).toBeGreaterThan(100);
    expect(levelOf(1_000_000).name).toBe('Legendary Explorer');
  });
  it('places total distance on the journey', () => {
    const j = journeyOf(350);
    expect(j.from.name).toBe('Bandung');
    expect(j.to?.name).toBe('Yogyakarta');
    expect(j.fraction).toBeCloseTo(0.5);
    expect(journeyOf(500000).to).toBeNull();
  });
  it('counts badge tiers', () => {
    expect(tierOf([1, 25, 100, 500], 0)).toBe(0);
    expect(tierOf([1, 25, 100, 500], 30)).toBe(2);
    expect(tierOf([1, 25, 100, 500], 9999)).toBe(4);
  });
});

describe('computeProgress', () => {
  it('rewards new squares, areas, regions and the max square once', () => {
    const p = computeProgress([ride(1, NOON, block(0, 0, 3)), ride(2, NOON + DAY, block(0, 0, 3))], []);
    const g1 = p.byRide[1];
    expect(g1.newTiles).toBe(9);
    expect(g1.newAreas).toBe(1);
    expect(g1.newRegions).toBe(1);
    expect(g1.square).toBe(3);
    // ride 5 + squares 9 + area 15 + region 50 + square 3×10 + badges Rider bronze 10, Max Square bronze 10
    expect(g1.xp).toBe(5 + 9 + 15 + 50 + 30 + 10 + 10);
    const g2 = p.byRide[2];
    expect(g2.newTiles).toBe(0);
    expect(g2.square).toBeNull();
    expect(g2.xp).toBe(5);
    expect(p.square.size).toBe(3);
  });
  it('caps square XP per ride', () => {
    const p = computeProgress([ride(1, NOON, block(0, 0, 1, 80))], []);
    expect(p.byRide[1].newTiles).toBe(80);
    expect(p.tiles.length).toBe(80);
    // ride, 50 squares max, 8 areas, 1 region, max square 1, badges: Rider, Explorer (50 squares), Wanderer (5 areas)
    expect(p.byRide[1].xp).toBe(5 + 50 + 8 * 15 + 50 + 10 + 10 + 10 + 10);
  });
  it('ignores short rides for ride XP and the journey, but keeps their squares', () => {
    const p = computeProgress([ride(1, NOON, ['5:5'], 300)], []);
    expect(p.km).toBe(0);
    expect(p.tiles).toEqual(['5:5']);
    expect(p.badges.find((b) => b.code === 'rides')!.tier).toBe(0);
  });
  it('reaches journey stops', () => {
    const p = computeProgress([ride(1, NOON, [], 100_000), ride(2, NOON + DAY, [], 60_000)], []);
    expect(p.byRide[1].stops).toEqual([]);
    expect(p.byRide[2].stops).toEqual(['Bandung']);
    expect(p.journey.to?.name).toBe('Yogyakarta');
    expect(p.badges.find((b) => b.code === 'distance')!.tier).toBe(1);
  });
  it('awards each badge tier once, in order', () => {
    const rides = Array.from({ length: 25 }, (_, i) => ride(i + 1, NOON + i * DAY, []));
    const p = computeProgress(rides, []);
    expect(p.byRide[1].badges).toContainEqual({ code: 'rides', tier: 1 });
    expect(p.byRide[25].badges).toContainEqual({ code: 'rides', tier: 2 });
    const all = Object.values(p.byRide).flatMap((g) => g.badges.filter((b) => b.code === 'rides'));
    expect(all.length).toBe(2);
  });
  it('tracks the best weekly streak', () => {
    const rides = [0, 1, 2, 3].map((w) => ride(w + 1, NOON + w * 7 * DAY, []));
    const p = computeProgress(rides, []);
    expect(p.badges.find((b) => b.code === 'streak')).toMatchObject({ tier: 1, value: 4 });
  });
  it('does not reward spots near an earlier spot', () => {
    const p = computeProgress([], [
      { id: 1, createdAt: NOON, lat: -6.3, lon: 106.6 },
      { id: 2, createdAt: NOON + 1, lat: -6.3003, lon: 106.6 },
      { id: 3, createdAt: NOON + 2, lat: -6.31, lon: 106.6 },
    ]);
    expect(p.spots).toBe(2);
    expect(p.bySpot[2].xp).toBe(0);
    expect(p.bySpot[1].badges).toContainEqual({ code: 'spots', tier: 1 });
  });
});

describe('squares map', () => {
  it('merges neighbouring squares in a row into one rectangle', () => {
    const g = squaresGeoJSON(['0:0', '0:1', '0:2', '0:5', '1:0']);
    expect(g.features.length).toBe(3);
    expect(g.features[0].geometry.coordinates[0][2]).toEqual([0.015, 0.005]);
    expect(squaresBounds(['0:0', '2:3'])).toEqual([0, 0, 0.02, 0.015]);
    expect(squaresBounds([])).toBeNull();
  });
});
