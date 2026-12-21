/** Gradient, climbs and where along the track a distance is. Pure functions. */
import type { ProfilePoint } from './elevation';

export type GradedPoint = ProfilePoint & { grade: number };
export type ClimbCategory = 'HC' | '1' | '2' | '3' | '4';
export type Climb = {
  startM: number;
  endM: number;
  lengthM: number;
  gainM: number;
  /** Percent. */
  avgGrade: number;
  maxGrade: number;
  category: ClimbCategory | null;
};
export type GradeBreakdown = {
  upM: number;
  flatM: number;
  downM: number;
  /** Uphill distance per band: <4%, 4–7%, 7–10%, >10%. */
  bands: [number, number, number, number];
  maxGrade: number;
};

/** Gradient band 0..3 for colouring: <4, 4–7, 7–10, >10 percent. Descents count as band 0. */
export function gradeBand(grade: number): 0 | 1 | 2 | 3 {
  return grade > 10 ? 3 : grade > 7 ? 2 : grade > 4 ? 1 : 0;
}

/** Index of the last point at or before `d` (profile sorted by distance). */
function indexAt<T extends { distM: number }>(p: T[], d: number): number {
  let lo = 0, hi = p.length - 1;
  if (d <= p[0].distM) return 0;
  if (d >= p[hi].distM) return hi;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (p[m].distM <= d) lo = m;
    else hi = m;
  }
  return lo;
}

/** Elevation at distance `d`, linearly interpolated. */
export function eleAt(p: ProfilePoint[], d: number): number {
  const i = indexAt(p, d);
  const a = p[i], b = p[Math.min(p.length - 1, i + 1)];
  if (b.distM === a.distM) return a.eleM;
  const t = Math.max(0, Math.min(1, (d - a.distM) / (b.distM - a.distM)));
  return a.eleM + (b.eleM - a.eleM) * t;
}

/** Gradient (%) at each point over a `baseM` stretch centred on it, capped at ±30%. */
export function withGrade(p: ProfilePoint[], baseM = 100): GradedPoint[] {
  if (p.length < 2) return p.map((q) => ({ ...q, grade: 0 }));
  const start = p[0].distM, end = p[p.length - 1].distM;
  return p.map((q) => {
    const a = Math.max(start, q.distM - baseM / 2);
    const b = Math.min(end, q.distM + baseM / 2);
    const g = b > a ? ((eleAt(p, b) - eleAt(p, a)) / (b - a)) * 100 : 0;
    return { ...q, grade: Math.max(-30, Math.min(30, g)) };
  });
}

/** Gradient at distance `d` from a graded profile (nearest point). */
export function gradeAt(p: GradedPoint[], d: number): number {
  const i = indexAt(p, d);
  const j = Math.min(p.length - 1, i + 1);
  return Math.abs(p[j].distM - d) < Math.abs(d - p[i].distM) ? p[j].grade : p[i].grade;
}

/** Climb category from length × average gradient, like most bike apps. */
export function climbCategory(lengthM: number, avgGrade: number): ClimbCategory | null {
  const score = lengthM * avgGrade;
  if (score >= 80_000) return 'HC';
  if (score >= 64_000) return '1';
  if (score >= 32_000) return '2';
  if (score >= 16_000) return '3';
  if (score >= 8_000) return '4';
  return null;
}

/**
 * Climbs: from a low point up to the top, allowing short dips. A climb ends once the road
 * drops more than 10 m (or a quarter of the climb so far) below its top.
 * Kept when it gains ≥ 20 m over ≥ 300 m at ≥ 3% on average.
 */
export function findClimbs(p: GradedPoint[]): Climb[] {
  const out: Climb[] = [];
  let i = 0;
  while (i < p.length - 1) {
    let start = i, top = i, j = i;
    while (j < p.length - 1) {
      j++;
      if (p[j].eleM > p[top].eleM) top = j;
      // Still on the flat or going down: move the start along.
      if (p[j].eleM <= p[start].eleM + 0.5 && p[top].eleM - p[start].eleM < 2) { start = j; top = j; continue; }
      const gain = p[top].eleM - p[start].eleM;
      if (p[top].eleM - p[j].eleM > Math.max(10, gain * 0.25)) break;
    }
    // The summit is where the road stops rising, not the end of a flat top.
    while (top > start && p[top - 1].eleM >= p[top].eleM - 0.5) top--;
    const gainM = p[top].eleM - p[start].eleM;
    const lengthM = p[top].distM - p[start].distM;
    if (gainM >= 20 && lengthM >= 300 && (gainM / lengthM) * 100 >= 3) {
      let maxGrade = 0;
      for (let k = start; k <= top; k++) maxGrade = Math.max(maxGrade, p[k].grade);
      const avgGrade = (gainM / lengthM) * 100;
      out.push({
        startM: p[start].distM,
        endM: p[top].distM,
        lengthM,
        gainM,
        avgGrade,
        maxGrade,
        category: climbCategory(lengthM, avgGrade),
      });
    }
    i = Math.max(i + 1, top > start ? top : j);
  }
  return out;
}

/** Distance uphill / flat / downhill (±2%), uphill split by band, and the steepest gradient. */
export function gradeBreakdown(p: GradedPoint[]): GradeBreakdown {
  const r: GradeBreakdown = { upM: 0, flatM: 0, downM: 0, bands: [0, 0, 0, 0], maxGrade: 0 };
  for (let i = 1; i < p.length; i++) {
    const d = p[i].distM - p[i - 1].distM;
    const g = p[i].grade;
    r.maxGrade = Math.max(r.maxGrade, g);
    if (g > 2) {
      r.upM += d;
      r.bands[gradeBand(g)] += d;
    } else if (g < -2) r.downM += d;
    else r.flatM += d;
  }
  return r;
}

// ---------- Position along the track ----------

type LatLon = { lat: number; lon: number };
export type TrackPoint = LatLon & { distM: number };

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;
function metres(a: LatLon, b: LatLon) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Every point with its distance from the start, measured the same way as the elevation profile. */
export function trackByDistance(segments: LatLon[][]): TrackPoint[] {
  const out: TrackPoint[] = [];
  let dist = 0;
  let prev: LatLon | null = null;
  for (const seg of segments) {
    for (const q of seg) {
      if (prev) dist += metres(prev, q);
      prev = q;
      const last = out[out.length - 1];
      // Skip points that add nothing (stops); keeps lookups quick on long rides.
      if (last && dist - last.distM < 3) continue;
      out.push({ lat: q.lat, lon: q.lon, distM: dist });
    }
  }
  return out;
}

/** Where on the track the rider was at distance `d`. */
export function positionAt(t: TrackPoint[], d: number): LatLon | null {
  if (!t.length) return null;
  const i = indexAt(t, d);
  const a = t[i], b = t[Math.min(t.length - 1, i + 1)];
  if (b.distM === a.distM) return { lat: a.lat, lon: a.lon };
  const k = Math.max(0, Math.min(1, (d - a.distM) / (b.distM - a.distM)));
  return { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k };
}

/** The part of the track between two distances. */
export function trackBetween(t: TrackPoint[], from: number, to: number): LatLon[] {
  const a = positionAt(t, from), b = positionAt(t, to);
  if (!a || !b) return [];
  return [a, ...t.filter((q) => q.distM > from && q.distM < to), b];
}

/** Track cut into pieces coloured by gradient band, for the map. */
export function gradeLines(
  t: TrackPoint[],
  p: GradedPoint[],
  stepM = 100,
): { band: 0 | 1 | 2 | 3; points: LatLon[] }[] {
  if (t.length < 2 || p.length < 2) return [];
  const end = t[t.length - 1].distM;
  const out: { band: 0 | 1 | 2 | 3; points: LatLon[] }[] = [];
  for (let d = 0; d < end; d += stepM) {
    const band = gradeBand(gradeAt(p, d + stepM / 2));
    const piece = trackBetween(t, d, Math.min(end, d + stepM));
    const last = out[out.length - 1];
    if (last && last.band === band) last.points.push(...piece.slice(1));
    else out.push({ band, points: piece });
  }
  return out;
}
