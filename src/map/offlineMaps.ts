import { OfflineManager, type OfflinePack, type OfflinePackStatus } from '@maplibre/maplibre-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_ZOOM, offlineParts } from './offlineArea';

/** Lists the tiles, label font and icons to save. Shared by both themes. */
const OFFLINE_STYLE_URL =
  process.env.EXPO_PUBLIC_OFFLINE_STYLE_URL ?? 'https://mattkedder.github.io/mooterio-app/map/offline-v1.json';
/** OpenFreeMap allows 50 MB per download; stop a little before that. */
const MAX_BYTES = 48_000_000;

type Meta = { routeId: number; part: number };
const metaOf = (p: OfflinePack) => p.metadata as Partial<Meta>;

async function packsOf(routeId: number): Promise<OfflinePack[]> {
  return (await OfflineManager.getPacks()).filter((p) => metaOf(p).routeId === routeId);
}

/** Removes the saved map of a route. Tiles another saved route needs are kept. */
export async function deleteOfflineMap(routeId: number) {
  for (const p of await packsOf(routeId)) {
    OfflineManager.removeListener(p.id);
    await OfflineManager.deletePack(p.id);
  }
}

export type OfflineMapState = {
  /** loading: reading what is saved. partial: some parts saved, or a download was interrupted. */
  phase: 'loading' | 'none' | 'downloading' | 'partial' | 'done';
  /** 0-100 of the part being downloaded. */
  percent: number;
  parts: number;
  partsDone: number;
  bytes: number;
  error: 'network' | 'size' | null;
};

/**
 * Saved map of one route. Each call to download() saves one part: OpenFreeMap wants large
 * areas split into separate downloads that the user starts.
 */
export function useOfflineMap(routeId: number, points: { lat: number; lon: number }[]) {
  const areas = useMemo(() => offlineParts(points), [points]);
  const [state, setState] = useState<OfflineMapState>({
    phase: 'loading', percent: 0, parts: areas.length, partsDone: 0, bytes: 0, error: null,
  });
  const alive = useRef(true);
  const busy = useRef(false);

  const refresh = useCallback(
    async (error: OfflineMapState['error'] = null) => {
      const statuses = await Promise.all((await packsOf(routeId)).map((p) => p.status()));
      const done = statuses.filter((x) => x?.state === 'complete').length;
      if (!alive.current) return;
      setState({
        phase: done >= areas.length ? 'done' : statuses.length ? 'partial' : 'none',
        percent: 0,
        parts: areas.length,
        partsDone: done,
        bytes: statuses.reduce((n, x) => n + (x?.completedResourceSize ?? 0), 0),
        error,
      });
    },
    [areas.length, routeId]
  );

  const onProgress = useCallback(
    (pack: OfflinePack, st: OfflinePackStatus) => {
      if (st.state === 'complete') {
        busy.current = false;
        refresh().catch(() => {});
      } else if (st.completedResourceSize > MAX_BYTES) {
        busy.current = false;
        OfflineManager.removeListener(pack.id);
        OfflineManager.deletePack(pack.id).then(() => refresh('size')).catch(() => {});
      } else if (alive.current && st.state === 'active') {
        setState((x) => ({ ...x, phase: 'downloading', percent: Math.min(99, Math.floor(st.percentage)), error: null }));
      }
    },
    [refresh]
  );
  // MapLibre keeps retrying by itself, so a lost connection only shows a hint.
  const onError = useCallback(() => {
    if (alive.current) setState((x) => (x.phase === 'downloading' ? { ...x, error: 'network' } : x));
  }, []);

  useEffect(() => {
    alive.current = true;
    (async () => {
      const packs = await packsOf(routeId);
      await refresh();
      // Re-attach to a download that kept running while this screen was closed.
      for (const p of packs) {
        if ((await p.status())?.state === 'active' && alive.current) {
          busy.current = true;
          setState((x) => ({ ...x, phase: 'downloading' }));
          await OfflineManager.addListener(p.id, onProgress, onError);
        }
      }
    })().catch(() => alive.current && setState((x) => ({ ...x, phase: 'none' })));
    return () => {
      // Listeners stay on, so the size limit still applies while this screen is closed.
      alive.current = false;
    };
  }, [routeId, refresh, onProgress, onError]);

  const download = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState((x) => ({ ...x, phase: 'downloading', percent: 0, error: null }));
    try {
      const packs = await packsOf(routeId);
      for (const p of packs) {
        if ((await p.status())?.state !== 'complete') {
          // Interrupted earlier: adding the listener also resumes it.
          await OfflineManager.addListener(p.id, onProgress, onError);
          return;
        }
      }
      const saved = new Set(packs.map((p) => metaOf(p).part));
      const part = areas.findIndex((_, i) => !saved.has(i));
      if (part < 0) {
        busy.current = false;
        await refresh();
        return;
      }
      const metadata: Meta = { routeId, part };
      await OfflineManager.createPack(
        { mapStyle: OFFLINE_STYLE_URL, bounds: areas[part], minZoom: 0, maxZoom: MAX_ZOOM, metadata },
        onProgress,
        onError
      );
    } catch {
      busy.current = false;
      await refresh('network').catch(() => {});
    }
  }, [areas, onError, onProgress, refresh, routeId]);

  const remove = useCallback(async () => {
    await deleteOfflineMap(routeId);
    busy.current = false;
    await refresh();
  }, [refresh, routeId]);

  return { state, download, remove };
}
