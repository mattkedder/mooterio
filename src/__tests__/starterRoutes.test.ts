import { describe, expect, it } from '@jest/globals';
import { offlineParts } from '../map/offlineArea';
import { prepareRoute } from '../route/route';
import { STARTERS, starterRoutes } from '../sample/starterRoutes';

describe('starter routes', () => {
  it('are complete, followable routes', () => {
    expect(STARTERS).toHaveLength(8);
    for (const r of STARTERS) {
      expect(r.lengthM).toBeGreaterThan(5000);
      expect(prepareRoute(r.points).turns.length).toBeGreaterThan(3);
      expect(offlineParts(r.points).length).toBeLessThanOrEqual(4);
    }
  });

  it('are offered until saved, and not to people with their own routes', () => {
    expect(starterRoutes([])).toHaveLength(8);
    expect(starterRoutes([STARTERS[0].name]).map((r) => r.name)).toEqual(STARTERS.slice(1).map((r) => r.name));
    expect(starterRoutes([STARTERS[0].name, 'My commute'])).toEqual([]);
  });
});
