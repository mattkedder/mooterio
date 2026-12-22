/** Turns a recorded ride into a route that is good to follow. Pure functions. */
import { medianFilter, rawProfile, resample, smooth, type ProfilePoint } from '../metrics/elevation';
import { distanceM, type LatLon } from './route';

type RidePoint = { lat: number; lon: number; speed?: number | null; altitude?: number | null };

/** Closer points than this add nothing but GPS wobble. */
const MIN_STEP_M = 8;
/** Below this speed the rider is standing: GPS drifts around the spot. */
const STANDING_MPS = 0.7;
/** How far the simplified line may be from the recorded one. */
const TOLERANCE_M = 5;
/** Spacing of the saved points, so the height profile keeps its shape on straight roads. */
const SPACING_M = 25;
/** A jump longer than this between recorded parts is worth telling the rider about. */
const GAP_M = 200;

type P = { lat: number; lon: number; d: number };

/** Distance from p to the line a-b, m (flat approximation, fine at this scale). */
function offLine(p: P, a: P, b: P): number {
  const ky = 111_195;
  const kx = ky * Math.cos((p.lat * Math.PI) / 180);
  const ax = (a.lon - p.lon) * kx, ay = (a.lat - p.lat) * ky;
  const dx = (b.lon - a.lon) * kx, dy = (b.lat - a.lat) * ky;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return Math.hypot(ax + dx * t, ay + dy * t);
}

/** Douglas-Peucker with its own stack: long rides would be too deep for recursion. */
function simplify(points: P[], tolerance: number): P[] {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let worst = tolerance, at = -1;
    for (let i = a + 1; i < b; i++) {
      const off = offLine(points[i], points[a], points[b]);
      if (off > worst) { worst = off; at = i; }
    }
    if (at > 0) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

export type RideRoute = { points: LatLon[]; /** longest straight jump over a missing part, m (0 = none) */ gapM: number };

/** null when the ride is too short to follow. */
export function rideToRoute(segments: RidePoint[][]): RideRoute | null {
  const thin: P[] = [];
  let d = 0;
  let prev: RidePoint | null = null;
  let gapM = 0;
  for (const seg of segments) {
    seg.forEach((p, i) => {
      if (prev) {
        const step = distanceM(prev, p);
        d += step;
        if (i === 0 && step > GAP_M) gapM = Math.max(gapM, step);
      }
      prev = p;
      const standing = typeof p.speed === 'number' && p.speed >= 0 && p.speed < STANDING_MPS;
      const last = thin[thin.length - 1];
      if (!last || (!standing && distanceM(last, p) >= MIN_STEP_M)) thin.push({ lat: p.lat, lon: p.lon, d });
    });
  }
  if (thin.length < 2) return null;

  // Heights: the same smoothing the ride summary uses, so both show about the same climb.
  const raw = rawProfile(segments);
  const heights: ProfilePoint[] = raw.length > 1 ? smooth(medianFilter(resample(raw, 10), 300), 60) : [];
  let h = 0;
  const eleAt = (dist: number) => {
    while (h < heights.length - 2 && heights[h + 1].distM < dist) h++;
    const a = heights[h], b = heights[h + 1];
    const t = Math.max(0, Math.min(1, (dist - a.distM) / (b.distM - a.distM || 1)));
    return a.eleM + (b.eleM - a.eleM) * t;
  };

  const line = simplify(thin, TOLERANCE_M);
  const points: LatLon[] = [];
  const add = (lat: number, lon: number, dist: number) =>
    points.push(heights.length > 1 ? { lat, lon, ele: eleAt(dist) } : { lat, lon });
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const n = Math.max(1, Math.round(distanceM(a, b) / SPACING_M));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      add(a.lat + (b.lat - a.lat) * t, a.lon + (b.lon - a.lon) * t, a.d + (b.d - a.d) * t);
    }
  }
  const end = line[line.length - 1];
  add(end.lat, end.lon, end.d);
  return { points, gapM };
}
