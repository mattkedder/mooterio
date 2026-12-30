/** Spots storage and the app-wide exploration progress (cached per ride). */
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { db } from '../db/database';
import { getSegmentsWithPoints, listSavedRides } from '../db/rides';
import { computeProgress, footprint, type Progress, type RideFootprint } from './engine';
import { t, type TextKey } from '../i18n';

export type SpotCategory = 'scenic' | 'rest_stop' | 'landmark' | 'hidden_gem' | 'cafe_food' | 'other';
export const CATEGORIES: { id: SpotCategory; label: TextKey }[] = [
  { id: 'scenic', label: 'Scenic' },
  { id: 'rest_stop', label: 'Rest stop' },
  { id: 'cafe_food', label: 'Food & drink' },
  { id: 'landmark', label: 'Landmark' },
  { id: 'hidden_gem', label: 'Hidden gem' },
  { id: 'other', label: 'Other' },
];

export type Spot = { id: number; name: string; category: SpotCategory; lat: number; lon: number; createdAt: number; rideId: number | null };
type SpotRow = { id: number; name: string; category: string; lat: number; lon: number; created_at: number; ride_id: number | null };
const toSpot = (r: SpotRow): Spot => ({
  id: r.id,
  name: r.name,
  category: r.category as SpotCategory,
  lat: r.lat,
  lon: r.lon,
  createdAt: r.created_at,
  rideId: r.ride_id,
});

export function listSpots(): Spot[] {
  return db.getAllSync<SpotRow>('SELECT * FROM spot ORDER BY created_at DESC').map(toSpot);
}
export function getSpot(id: number): Spot | null {
  const r = db.getFirstSync<SpotRow>('SELECT * FROM spot WHERE id = ?', [id]);
  return r ? toSpot(r) : null;
}
export function addSpot(lat: number, lon: number, rideId: number | null): number {
  const n = (db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM spot')?.n ?? 0) + 1;
  const res = db.runSync('INSERT INTO spot (name, category, lat, lon, created_at, ride_id) VALUES (?, ?, ?, ?, ?, ?)', [
    t('Spot {n}', { n }),
    'other',
    lat,
    lon,
    Date.now(),
    rideId,
  ]);
  return Number(res.lastInsertRowId);
}
export function updateSpot(id: number, name: string, category: SpotCategory) {
  db.runSync('UPDATE spot SET name = ?, category = ? WHERE id = ?', [name.trim() || t('Spot'), category, id]);
}
export function deleteSpot(id: number) {
  db.runSync('DELETE FROM spot WHERE id = ?', [id]);
}

// Footprints only change while a ride records, so finished rides are cached.
const FP_KEY = (id: number) => `explore.fp.v1.${id}`;
function rideFootprint(ride: { id: number; startedAt: number; distanceM: number }): RideFootprint {
  const cached = Storage.getItemSync(FP_KEY(ride.id));
  if (cached) return JSON.parse(cached) as RideFootprint;
  const fp = footprint(ride, getSegmentsWithPoints(ride.id).map((s) => s.points));
  Storage.setItemSync(FP_KEY(ride.id), JSON.stringify(fp));
  return fp;
}

export function loadProgress(): Progress {
  const rides = listSavedRides().map(rideFootprint);
  const spots = db.getAllSync<SpotRow>('SELECT * FROM spot').map((r) => ({ id: r.id, createdAt: r.created_at, lat: r.lat, lon: r.lon }));
  return computeProgress(rides, spots);
}

/** Progress, recomputed whenever the screen regains focus. */
export function useProgress(): Progress {
  const [p, setP] = useState(loadProgress);
  useFocusEffect(useCallback(() => setP(loadProgress()), []));
  return p;
}
