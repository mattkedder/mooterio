import { describe, expect, it } from '@jest/globals';
import { computeProgress, footprint, levelOf, zoneOf, type RideFootprint } from '../explore/engine';

const DAY = 86_400_000;
const ride = (id: number, at: number, zones: string[], tiles: string[], distanceM = 5000): RideFootprint => ({
  rideId: id,
  startedAt: at,
  distanceM,
  zones,
  tiles,
});
const tiles = (n: number, prefix = 't') => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe('zones', () => {
  it('finds the nearest zone centre', () => {
    expect(zoneOf({ lat: -6.3016, lon: 106.6528 })?.name).toBe('BSD');
    expect(zoneOf({ lat: -6.44, lon: 106.63 })?.name).toBe('Rumpin');
  });
  it('returns null far away', () => {
    expect(zoneOf({ lat: -6.9, lon: 107.6 })).toBeNull();
  });
  it('footprint collects zones and tiles', () => {
    const f = footprint({ id: 1, startedAt: 0, distanceM: 2000 }, [[{ lat: -6.3016, lon: 106.6528 }, { lat: -6.3016, lon: 106.6629 }]]);
    expect(f.zones).toEqual(['Z01']);
    expect(f.tiles.length).toBe(2);
  });
});

describe('levels', () => {
  it('uses the explorer thresholds', () => {
    expect(levelOf(0).name).toBe('Rookie Explorer');
    expect(levelOf(49).n).toBe(1);
    expect(levelOf(50).n).toBe(2);
    expect(levelOf(1000)).toMatchObject({ n: 6, next: null });
  });
});

describe('computeProgress', () => {
  it('rewards a ride, its new zone and new tiles once', () => {
    const p = computeProgress([ride(1, 0, ['Z01'], tiles(5)), ride(2, DAY, ['Z01'], tiles(5))], []);
    expect(p.byRide[1].xp).toBe(5 + 25 + 5);
    expect(p.byRide[2].xp).toBe(5); // same zone and tiles: only the ride itself
    expect(p.xp).toBe(40);
    expect(p.badges.map((b) => b.code)).toContain('first_ride');
  });

  it('caps tile XP per ride', () => {
    const p = computeProgress([ride(1, 0, [], tiles(80))], []);
    expect(p.byRide[1].xp).toBe(5 + 30);
    expect(p.tiles).toBe(80);
  });

  it('gives no ride XP for very short rides', () => {
    const p = computeProgress([ride(1, 0, [], [], 300)], []);
    expect(p.xp).toBe(0);
    expect(p.badges).toEqual([]);
  });

  it('ignores a spot pinned next to an earlier one', () => {
    const p = computeProgress([], [
      { id: 1, createdAt: 0, lat: -6.3, lon: 106.65 },
      { id: 2, createdAt: 1, lat: -6.3003, lon: 106.65 }, // ~33 m away
      { id: 3, createdAt: 2, lat: -6.31, lon: 106.65 },
    ]);
    expect(p.bySpot[2].xp).toBe(0);
    expect(p.spots).toBe(2);
    expect(p.xp).toBe(20);
  });

  it('awards zone and streak badges', () => {
    const rides = [0, 1, 2, 3].map((w) => ride(w + 1, w * 7 * DAY, [`Z0${w + 1}`], []));
    const codes = computeProgress(rides, []).badges.map((b) => b.code);
    expect(codes).toEqual(expect.arrayContaining(['zone_explorer', 'weekly_rider']));
    expect(codes).not.toContain('zone_conqueror');
  });
});
