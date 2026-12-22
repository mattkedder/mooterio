import { useCallback, useEffect, useState } from 'react';
import { getActiveRide, type Ride } from '../db/rides';
import { isStalled, pendingInterruption } from '../recording/interruption';
import { ensureRecording, isRecordingServiceRunning } from '../recording/rideService';

/** Polls the active ride from SQLite (the background task writes it). */
export function useActiveRide(intervalMs = 1000) {
  const [ride, setRide] = useState<Ride | null>(() => getActiveRide());
  const [serviceRunning, setServiceRunning] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    setRide(getActiveRide());
    await ensureRecording();
    setServiceRunning(await isRecordingServiceRunning());
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh, intervalMs]);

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
