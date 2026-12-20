/**
 * Saves ride GPX files into a folder the user picks once (Android Storage Access Framework),
 * so websites like strava.com and komoot.com can pick them in their "Select file" dialogs.
 */
import { StorageAccessFramework as SAF, writeAsStringAsync } from 'expo-file-system/legacy';
import Storage from 'expo-sqlite/kv-store';
import { getRide, getSegmentsWithPoints } from '../db/rides';
import { buildGpx, gpxFileName } from '../gpx/build';

const FOLDER_KEY = 'export.folder';

export const getExportFolder = () => Storage.getItemSync(FOLDER_KEY);

/** "content://…/tree/primary%3ADownload%2FMooterio" → "Download/Mooterio". */
export function folderLabel(uri: string | null): string | null {
  if (!uri) return null;
  const tree = decodeURIComponent(uri.split('/tree/')[1] ?? '');
  return tree.replace(/^primary:/, '') || 'Chosen folder';
}

/** Asks Android for a folder. Returns its uri, or null if the user backed out. */
export async function chooseExportFolder(): Promise<string | null> {
  const res = await SAF.requestDirectoryPermissionsAsync();
  if (!res.granted) return null;
  Storage.setItemSync(FOLDER_KEY, res.directoryUri);
  return res.directoryUri;
}

/**
 * Writes the ride's GPX into the export folder and returns the file name.
 * Throws 'NO_FOLDER' when no folder is chosen yet (or access was lost).
 */
export async function saveRideGpx(rideId: number): Promise<string> {
  const ride = getRide(rideId);
  if (!ride) throw new Error('Ride not found');
  const segments = getSegmentsWithPoints(rideId).map((s) => s.points);
  if (!segments.some((s) => s.length >= 2)) throw new Error('This ride has no GPS track to export.');
  const folder = getExportFolder();
  if (!folder) throw new Error('NO_FOLDER');
  const name = gpxFileName(ride.title, ride.startedAt);
  let uri: string;
  try {
    // octet-stream keeps Android from changing the ".gpx" name.
    uri = await SAF.createFileAsync(folder, name, 'application/octet-stream');
  } catch {
    Storage.removeItemSync(FOLDER_KEY);
    throw new Error('NO_FOLDER');
  }
  await writeAsStringAsync(uri, buildGpx(ride.title, ride.startedAt, segments));
  return decodeURIComponent(uri.split('%2F').pop() ?? name).split('/').pop() ?? name;
}
