/**
 * Strava connection: OAuth sign-in, token refresh and GPX upload.
 * Client ID / secret come from .env.local (EXPO_PUBLIC_STRAVA_CLIENT_ID / _SECRET), baked in at build time.
 * Tokens live in the Android keystore (expo-secure-store); per-ride upload results in kv-store.
 */
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { getRide, getSegmentsWithPoints } from '../db/rides';
import { buildGpx, gpxFileName } from '../gpx/build';
import { t } from '../i18n';

const CLIENT_ID = process.env.EXPO_PUBLIC_STRAVA_CLIENT_ID ?? '';
const CLIENT_SECRET = process.env.EXPO_PUBLIC_STRAVA_CLIENT_SECRET ?? '';
/** Strava allows any redirect on "localhost" when the app's callback domain is set to localhost. */
export const STRAVA_REDIRECT = 'tuntun://localhost/strava-auth';
const API = 'https://www.strava.com/api/v3';
const TOKEN_KEY = 'strava.tokens';

export const stravaConfigured = () => CLIENT_ID !== '' && CLIENT_SECRET !== '';

type Tokens = { access: string; refresh: string; expiresAt: number; athlete: string };

async function readTokens(): Promise<Tokens | null> {
  const raw = await SecureStore.getItemAsync(TOKEN_KEY);
  return raw ? (JSON.parse(raw) as Tokens) : null;
}

async function tokenRequest(params: Record<string, string>) {
  const body = new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }).toString();
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) throw new Error(t('Strava sign-in failed ({status})', { status: res.status }));
  return (await res.json()) as {
    access_token: string;
    refresh_token: string;
    expires_at: number;
    athlete?: { firstname?: string; lastname?: string };
  };
}

/** Opens Strava's sign-in page; resolves to the athlete name, or null if the user backed out. */
export async function connectStrava(): Promise<string | null> {
  if (!stravaConfigured()) throw new Error(t('Strava is not set up in this build (missing Client ID / Secret).'));
  const url =
    'https://www.strava.com/oauth/mobile/authorize?' +
    new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: STRAVA_REDIRECT,
      response_type: 'code',
      approval_prompt: 'auto',
      scope: 'activity:write,read',
    }).toString();
  const result = await WebBrowser.openAuthSessionAsync(url, STRAVA_REDIRECT);
  if (result.type !== 'success') return null;
  const q = new URL(result.url).searchParams;
  if (q.get('error')) return null;
  const code = q.get('code');
  if (!code) return null;
  if (!(q.get('scope') ?? '').includes('activity:write')) {
    throw new Error(t('Mooterio needs permission to upload activities. Connect again and keep that box ticked.'));
  }
  const granted = await tokenRequest({ code, grant_type: 'authorization_code' });
  const athlete = [granted.athlete?.firstname, granted.athlete?.lastname].filter(Boolean).join(' ') || t('Strava athlete');
  const tokens: Tokens = { access: granted.access_token, refresh: granted.refresh_token, expiresAt: granted.expires_at, athlete };
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(tokens));
  return athlete;
}

export async function disconnectStrava() {
  const tokens = await readTokens();
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  if (tokens) {
    // Best effort: also revoke access on Strava's side.
    fetch('https://www.strava.com/oauth/deauthorize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.access}` },
    }).catch(() => {});
  }
}

/** A valid access token, refreshed when it is about to expire. Null when not connected. */
async function accessToken(): Promise<string | null> {
  const tokens = await readTokens();
  if (!tokens) return null;
  if (tokens.expiresAt - 120 > Date.now() / 1000) return tokens.access;
  const t = await tokenRequest({ refresh_token: tokens.refresh, grant_type: 'refresh_token' });
  const next: Tokens = { ...tokens, access: t.access_token, refresh: t.refresh_token, expiresAt: t.expires_at };
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(next));
  return next.access;
}

/** Name of the connected athlete, or null. Re-reads when `reload` is called. */
export function useStravaAthlete(): [string | null, () => void] {
  const [athlete, setAthlete] = useState<string | null>(null);
  const reload = useCallback(() => {
    readTokens().then((t) => setAthlete(t?.athlete ?? null));
  }, []);
  useEffect(reload, [reload]);
  return [athlete, reload];
}

// ---- uploads -------------------------------------------------------------

const uploadKey = (rideId: number) => `strava.ride.${rideId}`;

/** Strava activity id for a ride already uploaded from this phone. */
export function uploadedActivityId(rideId: number): string | null {
  return Storage.getItemSync(uploadKey(rideId));
}

export const activityUrl = (id: string) => `https://www.strava.com/activities/${id}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Uploads a ride as a Strava activity and waits until Strava has processed it. Returns the activity id. */
export async function uploadRideToStrava(rideId: number): Promise<string> {
  const token = await accessToken();
  if (!token) throw new Error(t('Connect Strava in Settings first.'));
  const ride = getRide(rideId);
  if (!ride) throw new Error(t('Ride not found'));
  const segments = getSegmentsWithPoints(rideId).map((s) => s.points);
  if (!segments.some((s) => s.length >= 2)) throw new Error(t('This ride has no GPS track to upload.'));

  const file = new File(Paths.cache, gpxFileName(ride.title, ride.startedAt));
  if (file.exists) file.delete();
  file.create();
  file.write(buildGpx(ride.title, ride.startedAt, segments));

  const form = new FormData();
  form.append('file', { uri: file.uri, name: file.name, type: 'application/gpx+xml' } as unknown as Blob);
  form.append('data_type', 'gpx');
  form.append('name', ride.title);
  form.append('external_id', `mooterio-${ride.startedAt}`);
  const res = await fetch(`${API}/uploads`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  if (res.status === 401) throw new Error(t('Strava access expired. Connect Strava again in Settings.'));
  if (!res.ok) throw new Error(t('Strava upload failed ({status})', { status: res.status }));
  let up = (await res.json()) as { id_str?: string; id: number; error: string | null; activity_id: number | null };
  const uploadId = up.id_str ?? String(up.id);

  // Strava processes uploads in the background; poll for up to ~40 s.
  for (let i = 0; i < 20 && !up.activity_id && !up.error; i++) {
    await sleep(2000);
    const r = await fetch(`${API}/uploads/${uploadId}`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.ok) up = await r.json();
  }
  if (up.error) {
    // Already on Strava: remember the existing activity when Strava tells us its id.
    const dup = /activities\/(\d+)/.exec(up.error);
    if (dup) {
      Storage.setItemSync(uploadKey(rideId), dup[1]);
      return dup[1];
    }
    throw new Error(up.error.replace(/<[^>]+>/g, ''));
  }
  if (!up.activity_id) throw new Error(t('Strava is still processing the ride. Check Strava in a minute.'));
  const id = String(up.activity_id);
  Storage.setItemSync(uploadKey(rideId), id);
  return id;
}
