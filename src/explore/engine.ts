/**
 * Offline exploration progress that works anywhere and never runs out:
 * explored squares, automatic areas and regions, the max square, a lifetime
 * journey, tiered badges, XP and levels.
 * Pure functions. Everything is recomputed from rides and spots, so a reward
 * can never be counted twice.
 */

type Point = { lat: number; lon: number };

const toRad = (d: number) => (d * Math.PI) / 180;
export function distanceKm(a: Point, b: Point): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// ---- grid -----------------------------------------------------------------

/** ~550 m squares. Areas are 10×10 squares (~5.5 km), regions 100×100 (~55 km). */
export const TILE_DEG = 0.005;
export const AREA_TILES = 10;
export const REGION_TILES = 100;

export type Tile = { y: number; x: number };
export const tileOf = (p: Point): Tile => ({ y: Math.floor(p.lat / TILE_DEG), x: Math.floor(p.lon / TILE_DEG) });
export const tileKey = (p: Point) => {
  const t = tileOf(p);
  return `${t.y}:${t.x}`;
};
export const parseTile = (key: string): Tile => {
  const [y, x] = key.split(':').map(Number);
  return { y, x };
};
const groupKey = (key: string, size: number) => {
  const t = parseTile(key);
  return `${Math.floor(t.y / size)}:${Math.floor(t.x / size)}`;
};
export const areaKey = (tile: string) => groupKey(tile, AREA_TILES);
export const regionKey = (tile: string) => groupKey(tile, REGION_TILES);

/** Edges of a square, in degrees. */
export function tileBounds(t: Tile) {
  return { south: t.y * TILE_DEG, west: t.x * TILE_DEG, north: (t.y + 1) * TILE_DEG, east: (t.x + 1) * TILE_DEG };
}

export type MaxSquare = { size: number; y: number; x: number }; // y, x: south-west tile

/** Largest k×k block of explored squares (dynamic programming over the grid). */
export function maxSquare(tiles: Iterable<string>): MaxSquare {
  const list = [...tiles].map(parseTile).sort((a, b) => a.y - b.y || a.x - b.x);
  const dp = new Map<string, number>();
  let best: MaxSquare = { size: 0, y: 0, x: 0 };
  for (const t of list) {
    const k =
      1 +
      Math.min(dp.get(`${t.y - 1}:${t.x}`) ?? 0, dp.get(`${t.y}:${t.x - 1}`) ?? 0, dp.get(`${t.y - 1}:${t.x - 1}`) ?? 0);
    dp.set(`${t.y}:${t.x}`, k);
    if (k > best.size) best = { size: k, y: t.y - k + 1, x: t.x - k + 1 };
  }
  return best;
}

export type RideFootprint = { rideId: number; startedAt: number; distanceM: number; tiles: string[] };

export function footprint(ride: { id: number; startedAt: number; distanceM: number }, segments: Point[][]): RideFootprint {
  const tiles = new Set<string>();
  for (const seg of segments) for (const p of seg) tiles.add(tileKey(p));
  return { rideId: ride.id, startedAt: ride.startedAt, distanceM: ride.distanceM, tiles: [...tiles] };
}

export type SpotLite = { id: number; createdAt: number; lat: number; lon: number };

// ---- lifetime journey -----------------------------------------------------

/** Rough road distances from Jakarta, then the big ones. */
export const JOURNEY: { name: string; km: number }[] = [
  { name: 'Jakarta', km: 0 },
  { name: 'Bandung', km: 150 },
  { name: 'Yogyakarta', km: 550 },
  { name: 'Surabaya', km: 880 },
  { name: 'Bali', km: 1300 },
  { name: 'Sabang to Merauke', km: 5250 },
  { name: 'Around the equator', km: 40075 },
  { name: 'To the Moon', km: 384400 },
];

export function journeyOf(km: number) {
  let i = 0;
  while (i + 1 < JOURNEY.length && km >= JOURNEY[i + 1].km) i++;
  const from = JOURNEY[i];
  const to = JOURNEY[i + 1] ?? null;
  return { km, reached: i, from, to, fraction: to ? (km - from.km) / (to.km - from.km) : 1 };
}

// ---- rules ----------------------------------------------------------------

export const XP = {
  ride: 5, // a ride of at least MIN_RIDE_M
  newTile: 1,
  maxTilesPerRide: 50,
  newArea: 15,
  newRegion: 50,
  squareStep: 10, // each time the max square grows by one
  spot: 10, // a new spot, not within SPOT_DUPLICATE_M of an earlier one
  stop: 25, // each journey stop reached
  tier: [10, 25, 50, 100], // badge tier: bronze, silver, gold, platinum
};
export const MIN_RIDE_M = 1000;
export const SPOT_DUPLICATE_M = 100;

/** Level n starts at 25·n·(n−1) XP: 0, 50, 150, 300, 500, 750… and never ends. */
export const levelMin = (n: number) => 25 * n * (n - 1);
export const LEVEL_NAMES: [number, string][] = [
  [1, 'Rookie Explorer'],
  [2, 'Local Explorer'],
  [3, 'Route Hunter'],
  [4, 'Trail Adventurer'],
  [5, 'Regional Explorer'],
  [8, 'Pathfinder'],
  [12, 'Long Rider'],
  [16, 'Island Crosser'],
  [20, 'Road Legend'],
  [30, 'Legendary Explorer'],
];
export function levelOf(xp: number) {
  let n = 1;
  while (xp >= levelMin(n + 1)) n++;
  const name = [...LEVEL_NAMES].reverse().find(([from]) => n >= from)![1];
  return { n, name, min: levelMin(n), next: levelMin(n + 1) };
}

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum'] as const;

export type BadgeCode = 'rides' | 'distance' | 'squares' | 'max_square' | 'areas' | 'streak' | 'spots' | 'early_bird';
type Stats = { rides: number; km: number; squares: number; maxSquare: number; areas: number; streak: number; spots: number; early: number };

export const BADGES: { code: BadgeCode; name: string; unit: string; steps: [number, number, number, number]; value: (s: Stats) => number }[] = [
  { code: 'rides', name: 'Rider', unit: 'rides', steps: [1, 25, 100, 500], value: (s) => s.rides },
  { code: 'distance', name: 'Distance', unit: 'km', steps: [100, 500, 2000, 10000], value: (s) => s.km },
  { code: 'squares', name: 'Explorer', unit: 'squares', steps: [50, 250, 1000, 5000], value: (s) => s.squares },
  { code: 'max_square', name: 'Max Square', unit: 'squares wide', steps: [3, 5, 10, 20], value: (s) => s.maxSquare },
  { code: 'areas', name: 'Wanderer', unit: 'areas', steps: [5, 15, 40, 100], value: (s) => s.areas },
  { code: 'streak', name: 'Consistent', unit: 'weeks in a row', steps: [4, 12, 26, 52], value: (s) => s.streak },
  { code: 'spots', name: 'Spot Collector', unit: 'spots', steps: [1, 10, 25, 100], value: (s) => s.spots },
  { code: 'early_bird', name: 'Early Bird', unit: 'rides before 6 am', steps: [1, 10, 50, 200], value: (s) => s.early },
];

/** 0 = none yet, 1 = bronze … 4 = platinum. */
export const tierOf = (steps: readonly number[], v: number) => steps.filter((s) => v >= s).length;

export type BadgeGain = { code: BadgeCode; tier: number };
export type Gain = {
  xp: number;
  newTiles: number;
  newAreas: number;
  newRegions: number;
  square: number | null; // new max square size, when it grew
  stops: string[]; // journey stops reached
  badges: BadgeGain[];
  /** The level reached with this ride (spots saved after it included), when it went up. */
  level: number | null;
};

export type Progress = {
  xp: number;
  level: ReturnType<typeof levelOf>;
  tiles: string[];
  areas: number;
  regions: number;
  square: MaxSquare;
  km: number;
  journey: ReturnType<typeof journeyOf>;
  spots: number;
  badges: { code: BadgeCode; tier: number; value: number }[];
  byRide: Record<number, Gain>;
  bySpot: Record<number, Gain>;
};

/** Monday-based week number since the epoch. */
const weekOf = (ts: number) => Math.floor((ts / 86_400_000 + 3) / 7);
const localHour = (ts: number) => new Date(ts).getHours();

export function computeProgress(rides: RideFootprint[], spots: SpotLite[]): Progress {
  type Ev = { at: number; ride?: RideFootprint; spot?: SpotLite };
  const events: Ev[] = [...rides.map((r) => ({ at: r.startedAt, ride: r })), ...spots.map((s) => ({ at: s.createdAt, spot: s }))].sort(
    (a, b) => a.at - b.at
  );
  const tiles = new Set<string>();
  const areas = new Set<string>();
  const regions = new Set<string>();
  const counted: SpotLite[] = [];
  const weeks = new Set<number>();
  const tiers = new Map<BadgeCode, number>();
  const byRide: Record<number, Gain> = {};
  const bySpot: Record<number, Gain> = {};
  let square: MaxSquare = { size: 0, y: 0, x: 0 };
  let xp = 0;
  let lastRide: Gain | null = null;
  let rideCount = 0;
  let early = 0;
  let km = 0;
  let bestStreak = 0;

  const streakAt = (w: number) => {
    let n = 0;
    while (weeks.has(w - n)) n++;
    return n;
  };
  const stats = (): Stats => ({
    rides: rideCount,
    km,
    squares: tiles.size,
    maxSquare: square.size,
    areas: areas.size,
    streak: bestStreak,
    spots: counted.length,
    early,
  });

  for (const ev of events) {
    const gain: Gain = { xp: 0, newTiles: 0, newAreas: 0, newRegions: 0, square: null, stops: [], badges: [], level: null };
    if (ev.ride) {
      const r = ev.ride;
      if (r.distanceM >= MIN_RIDE_M) {
        gain.xp += XP.ride;
        rideCount++;
        if (localHour(r.startedAt) < 6) early++;
        weeks.add(weekOf(r.startedAt));
        bestStreak = Math.max(bestStreak, streakAt(weekOf(r.startedAt)));
        const before = journeyOf(km).reached;
        km += r.distanceM / 1000;
        const after = journeyOf(km).reached;
        for (let i = before + 1; i <= after; i++) gain.stops.push(JOURNEY[i].name);
        gain.xp += gain.stops.length * XP.stop;
      }
      for (const t of r.tiles) {
        if (tiles.has(t)) continue;
        tiles.add(t);
        gain.newTiles++;
        const a = areaKey(t);
        if (!areas.has(a)) {
          areas.add(a);
          gain.newAreas++;
        }
        const g = regionKey(t);
        if (!regions.has(g)) {
          regions.add(g);
          gain.newRegions++;
        }
      }
      gain.xp += Math.min(gain.newTiles, XP.maxTilesPerRide) * XP.newTile;
      gain.xp += gain.newAreas * XP.newArea + gain.newRegions * XP.newRegion;
      if (gain.newTiles) {
        const next = maxSquare(tiles);
        if (next.size > square.size) {
          gain.xp += (next.size - square.size) * XP.squareStep;
          gain.square = next.size;
          square = next;
        }
      }
      byRide[r.rideId] = gain;
      lastRide = gain;
    } else if (ev.spot) {
      const s = ev.spot;
      if (!counted.some((c) => distanceKm(c, s) * 1000 < SPOT_DUPLICATE_M)) {
        counted.push(s);
        gain.xp += XP.spot;
      }
      bySpot[s.id] = gain;
    }
    // Badge tiers reached by this event.
    const st = stats();
    for (const b of BADGES) {
      const was = tiers.get(b.code) ?? 0;
      const now = tierOf(b.steps, b.value(st));
      for (let t = was + 1; t <= now; t++) {
        gain.badges.push({ code: b.code, tier: t });
        gain.xp += XP.tier[t - 1];
      }
      tiers.set(b.code, now);
    }
    const levelBefore = levelOf(xp).n;
    xp += gain.xp;
    const levelNow = levelOf(xp).n;
    if (levelNow > levelBefore) {
      gain.level = levelNow;
      if (lastRide) lastRide.level = levelNow;
    }
  }

  const st = stats();
  return {
    xp,
    level: levelOf(xp),
    tiles: [...tiles],
    areas: areas.size,
    regions: regions.size,
    square,
    km,
    journey: journeyOf(km),
    spots: counted.length,
    badges: BADGES.map((b) => ({ code: b.code, tier: tiers.get(b.code) ?? 0, value: b.value(st) })),
    byRide,
    bySpot,
  };
}
