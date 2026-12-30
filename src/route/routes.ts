import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState } from 'react';
import { db } from '../db/database';
import { prepareRoute, type LatLon, type PreparedRoute } from './route';
import { t } from '../i18n';

export type RouteSource = 'gpx' | 'planned' | 'ride';

export type SavedRoute = { id: number; name: string; createdAt: number; source: RouteSource; lengthM: number };

type Row = { id: number; name: string; created_at: number; source: RouteSource; length_m: number };
const toRoute = (r: Row): SavedRoute => ({ id: r.id, name: r.name, createdAt: r.created_at, source: r.source, lengthM: r.length_m });

/** Points are stored compactly as [[lat, lon, ele?], ...] with ~1 m precision. */
const encode = (points: LatLon[]) =>
  JSON.stringify(
    points.map((p) => (p.ele !== undefined ? [+p.lat.toFixed(6), +p.lon.toFixed(6), +p.ele.toFixed(1)] : [+p.lat.toFixed(6), +p.lon.toFixed(6)]))
  );

export function saveRoute(name: string, source: RouteSource, points: LatLon[]): number {
  const prepared = prepareRoute(points);
  const r = db.runSync(
    'INSERT INTO route (name, created_at, source, length_m, points) VALUES (?, ?, ?, ?, ?)',
    name.trim() || t('Route'),
    Date.now(),
    source,
    prepared.lengthM,
    encode(prepared.points)
  );
  return Number(r.lastInsertRowId);
}

export function listRoutes(): SavedRoute[] {
  return db.getAllSync<Row>('SELECT id, name, created_at, source, length_m FROM route ORDER BY created_at DESC').map(toRoute);
}

export function getRoute(id: number): SavedRoute | null {
  const r = db.getFirstSync<Row>('SELECT id, name, created_at, source, length_m FROM route WHERE id = ?', id);
  return r ? toRoute(r) : null;
}

export function loadRoute(id: number): PreparedRoute | null {
  const r = db.getFirstSync<{ points: string }>('SELECT points FROM route WHERE id = ?', id);
  if (!r) return null;
  const pts = (JSON.parse(r.points) as number[][]).map(([lat, lon, ele]) => (ele !== undefined ? { lat, lon, ele } : { lat, lon }));
  return prepareRoute(pts);
}

export function renameRoute(id: number, name: string) {
  db.runSync('UPDATE route SET name = ? WHERE id = ?', name.trim() || t('Route'), id);
}

export function deleteRoute(id: number) {
  if (getActiveRouteId() === id) setActiveRouteId(null);
  db.runSync('DELETE FROM route WHERE id = ?', id);
}

// ---------- routes made from a ride ----------

const fromRideKey = (rideId: number) => `routeOfRide:${rideId}`;

/** The route saved from this ride, if it still exists. */
export function routeOfRide(rideId: number): number | null {
  const v = Number(Storage.getItemSync(fromRideKey(rideId)));
  return v > 0 && getRoute(v) ? v : null;
}

export function saveRideAsRoute(rideId: number, name: string, points: LatLon[]): number {
  const id = saveRoute(name, 'ride', points);
  Storage.setItemSync(fromRideKey(rideId), String(id));
  return id;
}

// ---------- the route to follow on the next / current ride ----------

const ACTIVE_KEY = 'activeRouteId';

export function getActiveRouteId(): number | null {
  const v = Number(Storage.getItemSync(ACTIVE_KEY));
  return Number.isInteger(v) && v > 0 && getRoute(v) ? v : null;
}

export function setActiveRouteId(id: number | null) {
  if (id === null) Storage.removeItemSync(ACTIVE_KEY);
  else Storage.setItemSync(ACTIVE_KEY, String(id));
}

export function useActiveRouteId(): [number | null, (id: number | null) => void, () => void] {
  const [id, setState] = useState<number | null>(getActiveRouteId);
  const set = useCallback((v: number | null) => {
    setActiveRouteId(v);
    setState(v);
  }, []);
  const reload = useCallback(() => setState(getActiveRouteId()), []);
  return [id, set, reload];
}
