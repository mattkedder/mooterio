/** Route following: GPX parsing, turn detection and progress along a route. Pure functions. */

export type LatLon = { lat: number; lon: number; /** elevation, m (from map data or GPX) */ ele?: number };

export type TurnKind =
  | 'slight-left' | 'left' | 'sharp-left'
  | 'slight-right' | 'right' | 'sharp-right'
  | 'u-turn' | 'arrive';

export type Turn = { kind: TurnKind; /** distance from route start, m */ atM: number };

export type PreparedRoute = {
  points: LatLon[];
  /** cumulative distance at each point, m */
  cum: number[];
  lengthM: number;
  /** turns in route order; the last one is always 'arrive' */
  turns: Turn[];
};

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function distanceM(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function bearing(a: LatLon, b: LatLon): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** -180..180, positive = clockwise (right). */
const angleDiff = (from: number, to: number) => ((to - from + 540) % 360) - 180;

// ---------- GPX ----------

const decode = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();

function attr(tag: string, name: string): number {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`));
  return m ? Number(m[1]) : NaN;
}

/** Reads track points (or route points when there is no track) from a GPX file. */
export function parseGpx(xml: string): { name: string | null; points: LatLon[] } {
  const read = (tagName: string) => {
    const out: LatLon[] = [];
    // <trkpt lat lon/> or <trkpt lat lon>…<ele>12.3</ele>…</trkpt>
    const re = new RegExp(`<${tagName}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tagName}>)`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml))) {
      const lat = attr(m[1], 'lat');
      const lon = attr(m[1], 'lon');
      if (!(Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) continue;
      const ele = Number(m[2]?.match(/<ele>\s*([^<]+?)\s*<\/ele>/)?.[1]);
      out.push(Number.isFinite(ele) && m[2]?.includes('<ele>') ? { lat, lon, ele } : { lat, lon });
    }
    return out;
  };
  let points = read('trkpt');
  if (points.length < 2) points = read('rtept');
  const nameMatch = xml.match(/<name>([\s\S]*?)<\/name>/);
  const name = nameMatch ? decode(nameMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/, '$1')) || null : null;
  return { name, points };
}

// ---------- preparing ----------

function pointAt(points: LatLon[], cum: number[], d: number): LatLon {
  if (d <= 0) return points[0];
  const last = points.length - 1;
  if (d >= cum[last]) return points[last];
  let lo = 0, hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid; else hi = mid;
  }
  const span = cum[hi] - cum[lo] || 1;
  const t = (d - cum[lo]) / span;
  return { lat: points[lo].lat + (points[hi].lat - points[lo].lat) * t, lon: points[lo].lon + (points[hi].lon - points[lo].lon) * t };
}

function classify(delta: number): TurnKind {
  const a = Math.abs(delta);
  const side = delta > 0 ? 'right' : 'left';
  if (a >= 160) return 'u-turn';
  if (a < 45) return `slight-${side}`;
  if (a < 125) return side;
  return `sharp-${side}`;
}

/** Window either side of a vertex used to measure the turn, m. */
const TURN_WINDOW_M = 20;
/** Smallest heading change that counts as a turn, degrees. */
const TURN_MIN_DEG = 30;

export function detectTurns(points: LatLon[], cum: number[]): Turn[] {
  const lengthM = cum[cum.length - 1] ?? 0;
  const candidates: { atM: number; delta: number }[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const at = cum[i];
    if (at < TURN_WINDOW_M / 2 || lengthM - at < TURN_WINDOW_M / 2) continue;
    const before = pointAt(points, cum, at - TURN_WINDOW_M);
    const after = pointAt(points, cum, at + TURN_WINDOW_M);
    if (distanceM(before, points[i]) < 3 || distanceM(points[i], after) < 3) continue;
    const delta = angleDiff(bearing(before, points[i]), bearing(points[i], after));
    if (Math.abs(delta) >= TURN_MIN_DEG) candidates.push({ atM: at, delta });
  }
  // One turn per corner: keep the sharpest candidate within each cluster.
  const turns: Turn[] = [];
  let group: { atM: number; delta: number }[] = [];
  const flush = () => {
    if (!group.length) return;
    const best = group.reduce((a, b) => (Math.abs(b.delta) > Math.abs(a.delta) ? b : a));
    turns.push({ kind: classify(best.delta), atM: best.atM });
    group = [];
  };
  for (const c of candidates) {
    if (group.length && c.atM - group[group.length - 1].atM > TURN_WINDOW_M * 1.5) flush();
    group.push(c);
  }
  flush();
  turns.push({ kind: 'arrive', atM: lengthM });
  return turns;
}

export function prepareRoute(raw: LatLon[]): PreparedRoute {
  const points: LatLon[] = [];
  for (const p of raw) if (!points.length || distanceM(points[points.length - 1], p) > 0.5) points.push(p);
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + distanceM(points[i - 1], points[i]));
  return { points, cum, lengthM: cum[cum.length - 1] ?? 0, turns: points.length >= 2 ? detectTurns(points, cum) : [] };
}

// ---------- progress ----------

/** Nearest point on segment i: distance along the route and distance off it, in metres. */
function projectOnSegment(route: PreparedRoute, i: number, pos: LatLon): { alongM: number; offM: number } {
  const a = route.points[i];
  const b = route.points[i + 1];
  const kx = Math.cos(rad(pos.lat)) * rad(1) * R;
  const ky = rad(1) * R;
  const ax = (a.lon - pos.lon) * kx, ay = (a.lat - pos.lat) * ky;
  const bx = (b.lon - pos.lon) * kx, by = (b.lat - pos.lat) * ky;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  const px = ax + dx * t, py = ay + dy * t;
  return { alongM: route.cum[i] + (route.cum[i + 1] - route.cum[i]) * t, offM: Math.hypot(px, py) };
}

function nearest(route: PreparedRoute, pos: LatLon, fromM: number, toM: number) {
  let best = { alongM: 0, offM: Infinity };
  for (let i = 0; i < route.points.length - 1; i++) {
    if (route.cum[i + 1] < fromM || route.cum[i] > toM) continue;
    const p = projectOnSegment(route, i, pos);
    if (p.offM < best.offM) best = p;
  }
  return best;
}

export type NavState = {
  alongM: number;
  offM: number;
  remainingM: number;
  next: Turn | null;
  toNextM: number;
};

/**
 * Where the rider is on the route. `lastAlongM` (from the previous call) keeps loops and
 * out-and-back routes from jumping to the wrong leg; pass null for the first fix.
 */
export function navigate(route: PreparedRoute, pos: LatLon, lastAlongM: number | null): NavState {
  let p = lastAlongM === null ? null : nearest(route, pos, lastAlongM - 100, lastAlongM + 2000);
  if (!p || p.offM > 60) {
    const global = nearest(route, pos, -Infinity, Infinity);
    if (!p || global.offM < p.offM) p = global;
  }
  const next = route.turns.find((t) => t.atM > p.alongM + 5) ?? null;
  return {
    alongM: p.alongM,
    offM: p.offM,
    remainingM: Math.max(0, route.lengthM - p.alongM),
    next,
    toNextM: next ? Math.max(0, next.atM - p.alongM) : 0,
  };
}

/** Off-route with hysteresis: leave at > 50 m, come back at < 30 m. */
export function isOffRoute(offM: number, wasOff: boolean): boolean {
  return wasOff ? offM >= 30 : offM > 50;
}

export const TURN_LABEL: Record<TurnKind, string> = {
  'slight-left': 'Slight left',
  left: 'Turn left',
  'sharp-left': 'Sharp left',
  'slight-right': 'Slight right',
  right: 'Turn right',
  'sharp-right': 'Sharp right',
  'u-turn': 'U-turn',
  arrive: 'Arrive',
};
