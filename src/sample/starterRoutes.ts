/** Ready-made routes for people who have not made their own yet. Tapping one saves a normal route. */
import { prepareRoute, type LatLon } from '../route/route';
import data from './routes.json';

export type StarterRoute = { name: string; points: LatLon[]; lengthM: number };

export const STARTERS: StarterRoute[] = (data as { name: string; points: number[][] }[]).map((r) => {
  const points = r.points.map(([lat, lon, ele]) => ({ lat, lon, ele }));
  return { name: r.name, points, lengthM: prepareRoute(points).lengthM };
});

/** The ones still to offer: not saved yet, and none once the user has a route of their own. */
export function starterRoutes(savedNames: string[]): StarterRoute[] {
  const names = new Set(STARTERS.map((r) => r.name));
  if (savedNames.some((n) => !names.has(n))) return [];
  return STARTERS.filter((r) => !savedNames.includes(r.name));
}
