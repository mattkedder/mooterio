import { useCallback, useEffect, useState } from 'react';
import { getActiveRide, type Ride } from '../db/rides';
import { isRecordingServiceRunning } from '../recording/rideService';

/** Polls the active ride from SQLite (the background task writes it). */
export function useActiveRide(intervalMs = 1000) {
  const [ride, setRide] = useState<Ride | null>(() => getActiveRide());
  const [serviceRunning, setServiceRunning] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    setRide(getActiveRide());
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

  return { ride, serviceRunning, now, refresh };
}
