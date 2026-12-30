import type { LatLon } from './route';
import { t } from '../i18n';

/**
 * Bike routing from the free public BRouter server (brouter.de, OpenStreetMap data).
 * No API key. It is a best-effort community service: keep requests to one per user action.
 */
const BROUTER_URL = 'https://brouter.de/brouter';

export type BikeProfile = 'fastbike' | 'trekking';

export async function planRoute(from: LatLon, to: LatLon, profile: BikeProfile): Promise<{ points: LatLon[]; lengthM: number }> {
  const lonlats = `${from.lon.toFixed(6)},${from.lat.toFixed(6)}%7C${to.lon.toFixed(6)},${to.lat.toFixed(6)}`;
  const url = `${BROUTER_URL}?lonlats=${lonlats}&profile=${profile}&alternativeidx=0&format=geojson`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch(url, { signal: ctrl.signal });
  } catch {
    throw new Error(t('No connection to the route planner. Check your internet and try again.'));
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  if (!res.ok) {
    throw new Error(/not mapped|no track|target island|from-position/i.test(text) ? t('No bike route found near this point.') : t('Route planner error ({status}).', { status: res.status }));
  }
  const data = JSON.parse(text) as {
    features: { properties: Record<string, unknown>; geometry: { coordinates: number[][] } }[];
  };
  const f = data.features?.[0];
  if (!f || f.geometry.coordinates.length < 2) throw new Error(t('No bike route found.'));
  return {
    points: f.geometry.coordinates.map(([lon, lat, ele]) => (Number.isFinite(ele) ? { lat, lon, ele } : { lat, lon })),
    lengthM: Number(f.properties['track-length']) || 0,
  };
}
