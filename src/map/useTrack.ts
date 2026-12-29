import { useEffect, useMemo, useRef, useState } from 'react';
import { getPointsAfter, getSegmentsWithPoints, type StoredFix } from '../db/rides';
import type { Fix } from '../domain/types';
import { useAppActive } from '../ui/useAppActive';
import { emptyLiveTrack, extendLiveTrack } from './track';

const NONE: Fix[][] = [];

/** A ride's recorded points per segment. With `refreshMs`, follows a ride that is still recording. */
export function useTrack(rideId: number | null | undefined, refreshMs?: number): Fix[][] {
  const saved = useMemo(
    () => (rideId && !refreshMs ? getSegmentsWithPoints(rideId).map((s) => s.points) : null),
    [rideId, refreshMs]
  );
  const live = useLiveTrack(refreshMs ? rideId : null, refreshMs ?? 0);
  return saved ?? live;
}

/**
 * The track of a recording ride, topped up every `refreshMs` with only the points stored since
 * the last look. Stops while the app is not on screen and catches up when it comes back.
 */
function useLiveTrack(rideId: number | null | undefined, refreshMs: number): Fix[][] {
  const appActive = useAppActive();
  const [shown, setShown] = useState<{ rideId: number; segments: Fix[][] }>({ rideId: 0, segments: NONE });
  const track = useRef({ rideId: 0, ...emptyLiveTrack<StoredFix>() });

  useEffect(() => {
    if (!rideId || !appActive) return;
    const load = () => {
      const from = track.current.rideId === rideId ? track.current : { rideId, ...emptyLiveTrack<StoredFix>() };
      const next = extendLiveTrack(from, getPointsAfter(rideId, from.lastId));
      if (next === track.current) return; // nothing new
      track.current = { ...next, rideId };
      setShown({ rideId, segments: next.segments });
    };
    const first = setTimeout(load, 0);
    const t = setInterval(load, refreshMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [rideId, refreshMs, appActive]);

  return rideId && shown.rideId === rideId ? shown.segments : NONE;
}
