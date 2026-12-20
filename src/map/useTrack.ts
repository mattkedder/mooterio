import { useEffect, useMemo, useState } from 'react';
import { getSegmentsWithPoints } from '../db/rides';
import type { Fix } from '../domain/types';

/** A ride's recorded points per segment. With `refreshMs`, reloads while the ride records. */
export function useTrack(rideId: number | null | undefined, refreshMs?: number): Fix[][] {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!rideId || !refreshMs) return;
    const t = setInterval(() => setTick((n) => n + 1), refreshMs);
    return () => clearInterval(t);
  }, [rideId, refreshMs]);
  // `tick` is the reload trigger for a ride that is still recording.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (rideId ? getSegmentsWithPoints(rideId).map((s) => s.points) : []), [rideId, tick]);
}
