import * as TaskManager from 'expo-task-manager';
import type { LocationObject } from 'expo-location';
import { ingestFixes } from './ingest';

export const LOCATION_TASK = 'tuntun-ride';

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
