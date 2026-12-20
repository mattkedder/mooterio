import { PermissionsAndroid, Platform } from 'react-native';
import * as Location from 'expo-location';
import {
  createRide,
  deleteRide,
  finishRide as dbFinish,
  getActiveRide,
  pauseRide as dbPause,
  resumeRide as dbResume,
} from '../db/rides';
import { breakSegment } from '../metrics/engine';
import { LOCATION_TASK } from './task';

export type PermissionResult = 'granted' | 'denied' | 'blocked' | 'services-off';

/** Asks for location (and, on Android 13+, notification) permission. */
export async function ensurePermissions(): Promise<PermissionResult> {
  if (!(await Location.hasServicesEnabledAsync())) {
    try {
      await Location.enableNetworkProviderAsync();
    } catch {
      return 'services-off';
    }
  }
  const current = await Location.getForegroundPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    if (!current.canAskAgain) return 'blocked';
    const asked = await Location.requestForegroundPermissionsAsync();
    status = asked.status;
    if (status !== 'granted') return asked.canAskAgain ? 'denied' : 'blocked';
  }
  // Without this the recording notification is hidden on Android 13+. Recording works either way.
  if (Platform.OS === 'android' && Platform.Version >= 33) {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => undefined);
  }
  return 'granted';
}

async function startUpdates() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) return;
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 1000,
    distanceInterval: 0,
    foregroundService: {
      notificationTitle: 'Mooterio is recording your ride',
      notificationBody: 'Tap to open the ride screen',
      notificationColor: '#C6F65A',
      killServiceOnDestroy: false,
    },
  });
}

async function stopUpdates() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
}

export async function isRecordingServiceRunning(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
}

/** Starts a ride. Call only after ensurePermissions() returned 'granted'. */
export async function startRide(): Promise<number> {
  const existing = getActiveRide();
  if (existing) {
    await startUpdates();
    return existing.id;
  }
  const id = createRide(Date.now());
  try {
    await startUpdates();
  } catch (e) {
    deleteRide(id); // nothing was recorded yet
    throw e;
  }
  return id;
}

export function pauseRide() {
  const ride = getActiveRide();
  if (!ride || ride.state !== 'RECORDING') return;
  // The service keeps running so resume is instant and the GPS stays warm.
  dbPause(ride, Date.now(), breakSegment(ride.metrics));
}

export async function resumeRide() {
  const ride = getActiveRide();
  if (!ride) return;
  if (ride.state === 'PAUSED') dbResume(ride, Date.now(), breakSegment(ride.metrics));
  await startUpdates(); // also restarts recording after Android killed the service
}

/** Stops recording and saves the ride. Returns its id. */
export async function finishRide(): Promise<number | null> {
  await stopUpdates();
  const ride = getActiveRide();
  if (!ride) return null;
  dbFinish(ride, Date.now());
  return ride.id;
}
