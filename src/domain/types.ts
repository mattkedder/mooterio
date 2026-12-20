/** A single GPS fix, in SI units. Timestamps are epoch milliseconds (UTC). */
export type Fix = {
  ts: number;
  lat: number;
  lon: number;
  /** Horizontal accuracy radius in metres, if known. */
  accuracy: number | null;
  /** Speed in m/s reported by the GPS, if known (null or negative = unknown). */
  speed: number | null;
  altitude: number | null;
};

export type RideState = 'RECORDING' | 'PAUSED' | 'SAVED';

export type SegmentEndReason = 'PAUSE' | 'GPS_GAP' | 'FINISH';

export type Units = 'metric' | 'imperial';
