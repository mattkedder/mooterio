import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getRide, getSegmentsWithPoints } from '../db/rides';
import { rideFileName } from '../gpx/build';
import { elevationOf } from '../metrics/elevation';
import { averageSpeedMps } from '../metrics/engine';
import { rideNumbers } from '../metrics/rideNumbers';
import { rideKcal } from '../metrics/stats';
import { getWeightKg } from '../settings/store';
import { buildFit } from './build';
import { t } from '../i18n';

/** The ride as a FIT file, with the same totals the summary screen shows. */
export function rideFit(rideId: number): { name: string; bytes: Uint8Array } {
  const ride = getRide(rideId);
  if (!ride) throw new Error(t('Ride not found'));
  const segs = getSegmentsWithPoints(rideId);
  const tracks = segs.map((s) => s.points);
  if (!tracks.some((s) => s.length >= 2)) throw new Error(t('This ride has no GPS track to export.'));
  const climb = elevationOf(tracks, 'gps')?.summary;
  const kg = getWeightKg();
  const bytes = buildFit(
    ride.startedAt,
    ride.endedAt,
    segs.map(({ segment, points }) => ({ ...segment, points })),
    {
      distanceM: ride.distanceM,
      movingMs: ride.movingMs,
      avgSpeedMps: averageSpeedMps(ride),
      maxSpeedMps: rideNumbers(ride).maxSpeedMps || null,
      climbM: climb?.gainM ?? null,
      descentM: climb?.lossM ?? null,
      kcal: kg ? rideKcal(ride.movingMs, ride.distanceM, kg) : null,
    }
  );
  return { name: rideFileName(ride.title, ride.startedAt, 'fit'), bytes };
}

/** Writes the ride as FIT to the cache folder and opens the Android share sheet. */
export async function shareRideFit(rideId: number) {
  const { name, bytes } = rideFit(rideId);
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/octet-stream', dialogTitle: t('Share ride FIT') });
}
