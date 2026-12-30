/**
 * Saves ride files (GPX, FIT) into a folder the user picks once (Android Storage Access Framework),
 * so websites like strava.com and komoot.com can pick them in their "Select file" dialogs.
 */
import { EncodingType, StorageAccessFramework as SAF, writeAsStringAsync } from 'expo-file-system/legacy';
import Storage from 'expo-sqlite/kv-store';
import { getRide, getSegmentsWithPoints } from '../db/rides';
import { rideFit } from '../fit/ride';
import { buildGpx, gpxFileName } from '../gpx/build';
import { t } from '../i18n';

const FOLDER_KEY = 'export.folder';

export const getExportFolder = () => Storage.getItemSync(FOLDER_KEY);

/** "content://…/tree/primary%3ADownload%2FMooterio" → "Download/Mooterio". */
export function folderLabel(uri: string | null): string | null {
  if (!uri) return null;
  const tree = decodeURIComponent(uri.split('/tree/')[1] ?? '');
  return tree.replace(/^primary:/, '') || t('Chosen folder');
}

/** Asks Android for a folder. Returns its uri, or null if the user backed out. */
export async function chooseExportFolder(): Promise<string | null> {
  const res = await SAF.requestDirectoryPermissionsAsync();
  if (!res.granted) return null;
  Storage.setItemSync(FOLDER_KEY, res.directoryUri);
  return res.directoryUri;
}

export async function saveRideGpx(rideId: number): Promise<string> {
  const ride = getRide(rideId);
  if (!ride) throw new Error(t('Ride not found'));
  const segments = getSegmentsWithPoints(rideId).map((s) => s.points);
  if (!segments.some((s) => s.length >= 2)) throw new Error(t('This ride has no GPS track to export.'));
  return saveToFolder(gpxFileName(ride.title, ride.startedAt), buildGpx(ride.title, ride.startedAt, segments));
}

export async function saveRideFit(rideId: number): Promise<string> {
  const { name, bytes } = rideFit(rideId);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return saveToFolder(name, btoa(binary), true);
}

/**
 * Writes a file into the export folder and returns its name.
 * Throws 'NO_FOLDER' when no folder is chosen yet (or access was lost).
 */
async function saveToFolder(name: string, content: string, base64 = false): Promise<string> {
  const folder = getExportFolder();
  if (!folder) throw new Error('NO_FOLDER');
  let uri: string;
  try {
    // octet-stream keeps Android from changing the file extension.
    uri = await SAF.createFileAsync(folder, name, 'application/octet-stream');
  } catch {
    Storage.removeItemSync(FOLDER_KEY);
    throw new Error('NO_FOLDER');
  }
  await writeAsStringAsync(uri, content, { encoding: base64 ? EncodingType.Base64 : EncodingType.UTF8 });
  return decodeURIComponent(uri.split('%2F').pop() ?? name).split('/').pop() ?? name;
}
