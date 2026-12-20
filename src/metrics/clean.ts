/** Robust per-ride numbers that GPS glitches cannot inflate. Pure functions. */
import type { Fix } from '../domain/types';

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;
function metres(a: Fix, b: Fix) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Fastest plausible bike speed (m/s); anything above is a GPS jump. */
export const MAX_PLAUSIBLE_MPS = 25; // 90 km/h

/**
 * Max speed held for a while: straight-line displacement over ~10 s windows
 * (position jitter cancels out), then the median of 5 consecutive windows,
 * so one bad fix — or one bad window — cannot set the record.
 */
export function cleanMaxSpeed(segments: Fix[][], windowMs = 10_000): number {
  let best = 0;
  for (const seg of segments) {
    const pts = seg.filter((p) => p.accuracy === null || p.accuracy <= 25);
    const speeds: number[] = [];
    let j = 0;
    for (let i = 0; i < pts.length; i++) {
      if (j < i) j = i;
      while (j < pts.length && pts[j].ts - pts[i].ts < windowMs) j++;
      if (j >= pts.length) break;
      const v = metres(pts[i], pts[j]) / ((pts[j].ts - pts[i].ts) / 1000);
      if (v <= MAX_PLAUSIBLE_MPS) speeds.push(v);
    }
    for (let k = 0; k + 5 <= speeds.length; k++) best = Math.max(best, median(speeds.slice(k, k + 5)));
  }
  return best;
}
