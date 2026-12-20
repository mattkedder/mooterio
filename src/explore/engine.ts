/**
 * Offline exploration progress: zones, explored tiles, XP, levels and badges.
 * Pure functions. XP rewards exploring and contributing, never speed or raw distance.
 * Everything is recomputed from rides and spots, so a reward can never be counted twice.
 */

type Point = { lat: number; lon: number };

export type Zone = { code: string; name: string; lat: number; lon: number };

/** Approximate area centres; a point belongs to the nearest centre within ZONE_RADIUS_KM. */
export const ZONES: Zone[] = [
  { code: 'Z01', name: 'BSD', lat: -6.3016, lon: 106.6528 },
  { code: 'Z02', name: 'Tangerang', lat: -6.1783, lon: 106.6319 },
  { code: 'Z03', name: 'Cisauk', lat: -6.331, lon: 106.638 },
  { code: 'Z04', name: 'Legok', lat: -6.3166, lon: 106.5833 },
  { code: 'Z05', name: 'Gunung Sindur', lat: -6.3833, lon: 106.6833 },
  { code: 'Z06', name: 'Parung Panjang', lat: -6.36, lon: 106.56 },
  { code: 'Z07', name: 'Rumpin', lat: -6.4361, lon: 106.6275 },
  { code: 'Z08', name: 'Tenjo', lat: -6.34, lon: 106.46 },
];
export const ZONE_RADIUS_KM = 8;

const toRad = (d: number) => (d * Math.PI) / 180;
export function distanceKm(a: Point, b: Point): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function zoneOf(p: Point): Zone | null {
  let best: Zone | null = null;
  let bestKm = ZONE_RADIUS_KM;
  for (const z of ZONES) {
    const d = distanceKm(p, z);
    if (d <= bestKm) {
      best = z;
      bestKm = d;
    }
  }
  return best;
}

/** ~550 m grid squares; a new square is "new ground". */
export const TILE_DEG = 0.005;
export const tileKey = (p: Point) => `${Math.floor(p.lat / TILE_DEG)}:${Math.floor(p.lon / TILE_DEG)}`;

export type RideFootprint = { rideId: number; startedAt: number; distanceM: number; zones: string[]; tiles: string[] };

export function footprint(ride: { id: number; startedAt: number; distanceM: number }, segments: Point[][]): RideFootprint {
  const zones = new Set<string>();
  const tiles = new Set<string>();
  for (const seg of segments) {
    for (const p of seg) {
      tiles.add(tileKey(p));
      const z = zoneOf(p);
      if (z) zones.add(z.code);
    }
  }
  return { rideId: ride.id, startedAt: ride.startedAt, distanceM: ride.distanceM, zones: [...zones], tiles: [...tiles] };
}

export type SpotLite = { id: number; createdAt: number; lat: number; lon: number };

// ---- rules ----------------------------------------------------------------

export const XP = {
  ride: 5, // a ride of at least MIN_RIDE_M
  newZone: 25,
  newTile: 1,
  maxTilesPerRide: 30,
  spot: 10, // a new spot, not within SPOT_DUPLICATE_M of an earlier one
};
export const MIN_RIDE_M = 1000;
export const SPOT_DUPLICATE_M = 100;

export const LEVELS = [
  { n: 1, name: 'Rookie Explorer', min: 0 },
  { n: 2, name: 'Local Explorer', min: 50 },
  { n: 3, name: 'Route Hunter', min: 150 },
  { n: 4, name: 'Trail Adventurer', min: 300 },
  { n: 5, name: 'Regional Explorer', min: 500 },
  { n: 6, name: 'Legendary Explorer', min: 1000 },
];

export function levelOf(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].min) i++;
  return { ...LEVELS[i], next: LEVELS[i + 1]?.min ?? null };
}

export type BadgeCode = 'first_ride' | 'first_spot' | 'spot_collector' | 'zone_explorer' | 'zone_conqueror' | 'pathfinder' | 'weekly_rider';

export const BADGES: { code: BadgeCode; name: string; how: string }[] = [
  { code: 'first_ride', name: 'First Ride', how: 'Finish a ride of 1 km or more' },
  { code: 'first_spot', name: 'First Spot', how: 'Pin your first spot' },
  { code: 'zone_explorer', name: 'Zone Explorer', how: 'Ride in 3 zones' },
  { code: 'pathfinder', name: 'Pathfinder', how: 'Explore 100 map squares' },
  { code: 'weekly_rider', name: 'Weekly Rider', how: 'Ride 4 weeks in a row' },
  { code: 'spot_collector', name: 'Spot Collector', how: 'Pin 10 different spots' },
  { code: 'zone_conqueror', name: 'Zone Conqueror', how: 'Ride in all 8 zones' },
];

export type Gain = { xp: number; newZones: string[]; newTiles: number; badges: BadgeCode[] };

export type Progress = {
  xp: number;
  level: ReturnType<typeof levelOf>;
  zones: string[];
  tiles: number;
  spots: number;
  badges: { code: BadgeCode; earnedAt: number }[];
  byRide: Record<number, Gain>;
  bySpot: Record<number, Gain>;
};

/** Monday-based week number since the epoch (local time is close enough for streaks). */
const weekOf = (ts: number) => Math.floor((ts / 86_400_000 + 3) / 7);

export function computeProgress(rides: RideFootprint[], spots: SpotLite[]): Progress {
  type Ev = { at: number; ride?: RideFootprint; spot?: SpotLite };
  const events: Ev[] = [...rides.map((r) => ({ at: r.startedAt, ride: r })), ...spots.map((s) => ({ at: s.createdAt, spot: s }))].sort(
    (a, b) => a.at - b.at
  );
  const zones = new Set<string>();
  const tiles = new Set<string>();
  const counted: SpotLite[] = [];
  const weeks = new Set<number>();
  const earned = new Map<BadgeCode, number>();
  const byRide: Record<number, Gain> = {};
  const bySpot: Record<number, Gain> = {};
  let xp = 0;
  let rideCount = 0;

  const streak = (w: number) => {
    let n = 0;
    while (weeks.has(w - n)) n++;
    return n;
  };

  for (const ev of events) {
    const gain: Gain = { xp: 0, newZones: [], newTiles: 0, badges: [] };
    const award = (code: BadgeCode, ok: boolean) => {
      if (ok && !earned.has(code)) {
        earned.set(code, ev.at);
        gain.badges.push(code);
      }
    };
    if (ev.ride) {
      const r = ev.ride;
      if (r.distanceM >= MIN_RIDE_M) {
        gain.xp += XP.ride;
        rideCount++;
        weeks.add(weekOf(r.startedAt));
      }
      for (const z of r.zones) {
        if (!zones.has(z)) {
          zones.add(z);
          gain.newZones.push(z);
          gain.xp += XP.newZone;
        }
      }
      for (const t of r.tiles) {
        if (!tiles.has(t)) {
          tiles.add(t);
          gain.newTiles++;
        }
      }
      gain.xp += Math.min(gain.newTiles, XP.maxTilesPerRide) * XP.newTile;
      award('first_ride', rideCount >= 1);
      award('zone_explorer', zones.size >= 3);
      award('zone_conqueror', zones.size >= ZONES.length);
      award('pathfinder', tiles.size >= 100);
      award('weekly_rider', r.distanceM >= MIN_RIDE_M && streak(weekOf(r.startedAt)) >= 4);
      byRide[r.rideId] = gain;
    } else if (ev.spot) {
      const s = ev.spot;
      const dup = counted.some((c) => distanceKm(c, s) * 1000 < SPOT_DUPLICATE_M);
      if (!dup) {
        counted.push(s);
        gain.xp += XP.spot;
      }
      award('first_spot', counted.length >= 1);
      award('spot_collector', counted.length >= 10);
      bySpot[s.id] = gain;
    }
    xp += gain.xp;
  }

  return {
    xp,
    level: levelOf(xp),
    zones: [...zones],
    tiles: tiles.size,
    spots: counted.length,
    badges: [...earned].map(([code, earnedAt]) => ({ code, earnedAt })),
    byRide,
    bySpot,
  };
}
