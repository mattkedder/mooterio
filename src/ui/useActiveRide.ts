import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { getActiveRide, type Ride } from '../db/rides';
import { isStalled, pendingInterruption } from '../recording/interruption';
import { ensureRecording, isRecordingServiceRunning } from '../recording/rideService';
import { useAppActive } from './useAppActive';

/**
 * Polls the active ride from SQLite (the background task writes it).
 * Only while its screen is the one being looked at: with the screen off, or under another
 * screen, polling would wake the phone every second for numbers nobody sees.
 */
export function useActiveRide(intervalMs = 1000) {
  const [ride, setRide] = useState<Ride | null>(() => getActiveRide());
  const [serviceRunning, setServiceRunning] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const focused = useIsFocused();
  const appActive = useAppActive();
  const visible = focused && appActive;

  const refresh = useCallback(async () => {
    setRide(getActiveRide());
    await ensureRecording();
    setServiceRunning(await isRecordingServiceRunning());
    setNow(Date.now());
  }, []);

  useEffect(() => {
    if (!visible) return;
    const first = setTimeout(refresh, 0); // also catches up right after coming back
    const t = setInterval(refresh, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh, intervalMs, visible]);

  return {
    ride,
    serviceRunning,
    /** Recording, but no GPS point has arrived for a while. */
    stalled: ride !== null && isStalled(ride, now),
    /** The ride was cut off earlier and the rider has not said yet whether to continue it. */
    interruption: pendingInterruption(ride),
    now,
    refresh,
  };
}
