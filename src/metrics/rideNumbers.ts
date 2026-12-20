/** Cleaned per-ride numbers (climb, max speed) from the track, cached once a ride is saved. */
import Storage from 'expo-sqlite/kv-store';
import { getSegmentsWithPoints, type Ride } from '../db/rides';
import { cleanMaxSpeed } from './clean';
import { elevationOf } from './elevation';
import type { RideNumbers } from './progress';

const KEY = (id: number) => `ridenum.v2.${id}`;

export function rideNumbers(ride: Ride): RideNumbers {
  const base = { id: ride.id, startedAt: ride.startedAt, distanceM: ride.distanceM, movingMs: ride.movingMs };
  const cached = Storage.getItemSync(KEY(ride.id));
  if (cached) return { ...base, ...(JSON.parse(cached) as { climbM: number | null; maxSpeedMps: number }) };
  const segs = getSegmentsWithPoints(ride.id).map((s) => s.points);
  const extra = { climbM: elevationOf(segs, 'gps')?.summary.gainM ?? null, maxSpeedMps: cleanMaxSpeed(segs) };
  if (ride.state === 'SAVED') Storage.setItemSync(KEY(ride.id), JSON.stringify(extra));
  return { ...base, ...extra };
}
