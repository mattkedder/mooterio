/** "Save GPX, then open the site's upload page" flow for Strava and Komoot (works with free accounts). */
import * as WebBrowser from 'expo-web-browser';
import { showDialog } from '../ui/Dialog';
import { chooseExportFolder, folderLabel, getExportFolder, saveRideFit, saveRideGpx } from './export';

export type Site = 'strava' | 'komoot';

const SITES: Record<Site, { name: string; url: string; steps: string }> = {
  strava: {
    name: 'Strava',
    url: 'https://www.strava.com/upload/select',
    steps: 'On Strava, tap "Select files" and pick it.',
  },
  komoot: {
    name: 'Komoot',
    url: 'https://www.komoot.com/upload',
    steps: 'On Komoot, choose the file and import it as a completed activity.',
  },
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Asks once where ride files go. Resolves true when a folder is set. */
export function askForFolder(): Promise<boolean> {
  return new Promise((resolve) =>
    showDialog(
      'Choose a folder for ride files',
      'Mooterio saves ride files there so Strava and Komoot can pick them. Tip: open Download, create a folder "Mooterio" and tap "Use this folder".',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Choose folder', onPress: () => chooseExportFolder().then((u) => resolve(!!u), () => resolve(false)) },
      ]
    )
  );
}

/** Saves the ride as a FIT file in the user's folder. */
export async function saveFitToFolder(rideId: number): Promise<void> {
  if (!getExportFolder() && !(await askForFolder())) return;
  try {
    const file = await saveRideFit(rideId);
    showDialog('FIT saved', `${file}\nin ${folderLabel(getExportFolder())}.`);
  } catch (e) {
    if (message(e) !== 'NO_FOLDER') showDialog('Could not save FIT', message(e));
    else if (await askForFolder()) return saveFitToFolder(rideId);
  }
}

/** Saves the ride's GPX, then offers to open the site's upload page. */
export async function uploadViaWebsite(rideId: number, site: Site) {
  const s = SITES[site];
  if (!getExportFolder() && !(await askForFolder())) return;
  let file: string;
  try {
    file = await saveRideGpx(rideId);
  } catch (e) {
    if (message(e) === 'NO_FOLDER' && (await askForFolder())) return uploadViaWebsite(rideId, site);
    if (message(e) !== 'NO_FOLDER') showDialog('Could not save GPX', message(e));
    return;
  }
  showDialog(`Saved for ${s.name}`, `${file}\nin ${folderLabel(getExportFolder())}.\n\n${s.steps}`, [
    { text: 'Later', style: 'cancel' },
    { text: `Open ${s.name}`, onPress: () => WebBrowser.openBrowserAsync(s.url) },
  ]);
}
