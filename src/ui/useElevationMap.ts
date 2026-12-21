import { useMemo, useState } from 'react';
import { gradeLines, positionAt, trackBetween, trackByDistance } from '../metrics/climbs';
import type { Elevation } from '../metrics/elevation';
import { gradeColors } from './ElevationProfile';
import { useTheme } from './theme';

type LatLon = { lat: number; lon: number };

/**
 * Links the elevation profile to the map: the dot under your finger, the selected climb,
 * and the track coloured by gradient. Pass the result's props to RideMap and ElevationProfile.
 */
export function useElevationMap(segments: LatLon[][], elev: Elevation | null) {
  const { name: theme } = useTheme();
  const [scrubM, setScrubM] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const track = useMemo(() => trackByDistance(segments), [segments]);
  const lines = useMemo(() => {
    if (!elev) return undefined;
    const gc = gradeColors(theme);
    return gradeLines(track, elev.chart).map((l) => ({ color: gc[l.band], points: l.points }));
  }, [track, elev, theme]);
  const climb = selected !== null ? elev?.climbs[selected] : undefined;
  const highlight = useMemo(() => (climb ? trackBetween(track, climb.startM, climb.endM) : null), [track, climb]);
  const marker = useMemo(() => (scrubM !== null ? positionAt(track, scrubM) : null), [track, scrubM]);

  return {
    map: { gradeLines: lines, highlight, marker },
    profile: { onScrub: setScrubM, selected, onSelect: setSelected },
  };
}
