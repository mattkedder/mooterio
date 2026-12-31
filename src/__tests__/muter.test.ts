import { describe, expect, it } from '@jest/globals';
import { computeProgress, LEVEL_NAMES, levelMin, levelOf } from '../explore/engine';
import { LOOK_LEVELS, muterXml } from '../explore/muter';

const ride = (rideId: number, day: number, tiles: string[]) => ({ rideId, startedAt: new Date(2026, 0, day, 9).getTime(), distanceM: 5000, tiles });
const spot = (id: number, day: number, hour: number) => ({ id, createdAt: new Date(2026, 0, day, hour).getTime(), lat: -6.3 - id, lon: 106.6 });

describe('Si Muter', () => {
  it('has one different look for every level name', () => {
    expect(LOOK_LEVELS).toEqual(LEVEL_NAMES.map(([from]) => from));
    expect(new Set(LOOK_LEVELS.map((n) => muterXml(n))).size).toBe(LEVEL_NAMES.length);
    expect(muterXml(7)).toBe(muterXml(5));
    expect(muterXml(99)).toBe(muterXml(30));
  });

  it('draws clean SVG, and locked looks in a single colour', () => {
    for (const n of LOOK_LEVELS) {
      expect(muterXml(n)).not.toMatch(/undefined|NaN|\$\{/);
      expect(new Set(muterXml(n, '#7C858E').match(/#[0-9A-Fa-f]{6}/g))).toEqual(new Set(['#7C858E']));
    }
  });
});

describe('level up', () => {
  it('is marked on the ride that reached the level, and only there', () => {
    const p = computeProgress([ride(1, 1, ['0:0', '0:1', '0:2']), ride(2, 2, ['0:0'])], []);
    expect(p.byRide[1].level).toBe(levelOf(p.byRide[1].xp).n);
    expect(p.byRide[1].level).toBeGreaterThan(1);
    expect(p.byRide[2].level).toBeNull();
  });

  it('counts spots saved during a ride for that ride', () => {
    const spots = Array.from({ length: 12 }, (_, i) => spot(i + 1, 1, 10));
    const alone = computeProgress([ride(1, 1, ['0:0'])], []);
    const p = computeProgress([ride(1, 1, ['0:0'])], spots);
    expect(p.level.n).toBeGreaterThan(alone.level.n);
    expect(p.byRide[1].level).toBe(p.level.n);
    expect(p.xp).toBeGreaterThanOrEqual(levelMin(p.level.n));
  });
});
