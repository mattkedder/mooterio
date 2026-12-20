import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getRide, getSegmentsWithPoints } from '../db/rides';
import { buildGpx, gpxFileName } from './build';

/** Writes the ride as GPX to the cache folder and opens the Android share sheet. */
export async function shareRideGpx(rideId: number) {
  const ride = getRide(rideId);
  if (!ride) throw new Error('Ride not found');
  const segments = getSegmentsWithPoints(rideId).map((s) => s.points);
  const file = new File(Paths.cache, gpxFileName(ride.title, ride.startedAt));
  if (file.exists) file.delete();
  file.create();
  file.write(buildGpx(ride.title, ride.startedAt, segments));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/gpx+xml', dialogTitle: 'Share ride GPX' });
}
