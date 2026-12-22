import * as TaskManager from 'expo-task-manager';
import type { LocationObject } from 'expo-location';
import { ingestFixes } from './ingest';
import { noteInterruption } from './interruption';

export const LOCATION_TASK = 'tuntun-ride';

// First thing in a new process: was a ride cut off? Must run before new fixes are stored.
try {
  noteInterruption();
} catch (e) {
  console.warn('Could not check for an interrupted ride', e);
}

// Defined at module load (imported from index.ts before the router), so
// Android can run it headless while the screen is off or the UI is gone.
TaskManager.defineTask<{ locations: LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  ingestFixes(
    data.locations.map((l) => ({
      ts: l.timestamp,
      lat: l.coords.latitude,
      lon: l.coords.longitude,
      accuracy: l.coords.accuracy,
      speed: l.coords.speed,
      altitude: l.coords.altitude,
    }))
  );
});
