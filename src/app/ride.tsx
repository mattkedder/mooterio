import { useBatteryLevel } from 'expo-battery';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RideMap } from '../map/RideMap';
import { MapSwitch } from '../map/MapSwitch';
import { setMapOn, useMapOn } from '../map/mapGuard';
import { useTrack } from '../map/useTrack';
import { ARRIVED_M, NavBanner } from '../route/NavBanner';
import { isOffRoute, navigate, type NavState } from '../route/route';
import { loadRoute, useActiveRouteId } from '../route/routes';
import { averageSpeedMps } from '../metrics/engine';
import { ensurePermissions, finishRide, pauseRide, resumeRide } from '../recording/rideService';
import { useRideMap, useRideMapHint, useRideScreenOn, useUnits } from '../settings/store';
import { Button, Icon, Metric, SquareButton, Stat, StatusPill, type Tone } from '../ui/components';
import { distanceUnit, distanceValue, duration, gpsQuality, speedUnit, speedValue, type GpsQuality } from '../ui/format';
import { colors, space, themed } from '../ui/theme';
import { useActiveRide } from '../ui/useActiveRide';
import { showDialog } from '../ui/Dialog';
import { addSpot } from '../explore/store';
import { t } from '../i18n';

const GPS_TONE: Record<GpsQuality, Tone> = { searching: 'muted', good: 'good', fair: 'warning', weak: 'error' };

export default function RideScreen() {
  const s = useS();
  // The screen stays on while the ride screen is open, unless the rider lets it turn off
  // to save battery (Settings). The ride records either way.
  const [screenOn] = useRideScreenOn();
  useEffect(() => {
    if (!screenOn) return;
    activateKeepAwakeAsync('ride').catch(() => {});
    return () => {
      deactivateKeepAwake('ride').catch(() => {});
    };
  }, [screenOn]);
  // Follow the phone's rotation while riding (handlebar mounts are often sideways).
  useFocusEffect(
    useCallback(() => {
      ScreenOrientation.unlockAsync().catch(() => {});
      return () => {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      };
    }, [])
  );
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [units] = useUnits();
  const battery = useBatteryLevel();
  const { ride, serviceRunning, stalled, refresh } = useActiveRide(1000);
  const [finishing, setFinishing] = useState(false);
  // Numbers only (no live map) is the battery-friendly way to ride: nothing to draw or download.
  // The app-wide map setting (off after a map crash) counts too, so the switch always shows what is on screen.
  const [rideMap, setRideMap] = useRideMap();
  const mapOn = useMapOn();
  const showMap = rideMap && mapOn;
  const [mapHint, setMapHint] = useRideMapHint();
  const segments = useTrack(showMap ? ride?.id : null, 5000);

  // Route following: recomputed on every new GPS fix.
  const [routeId, setRouteId] = useActiveRouteId();
  const route = useMemo(() => (routeId ? loadRoute(routeId) : null), [routeId]);
  const fix = ride?.metrics.last ?? null;
  const [nav, setNav] = useState<{ ts: number; state: NavState | null; off: boolean }>({ ts: 0, state: null, off: false });
  if (route && fix && fix.ts !== nav.ts) {
    const state = navigate(route, fix, nav.state?.alongM ?? null);
    setNav({ ts: fix.ts, state, off: isOffRoute(state.offM, nav.off) });
  }
  const navOff = nav.off;
  // Turn coming up (or arrival): one buzz per instruction.
  const turnSoon = nav.state?.next && nav.state.toNextM <= (nav.state.next.kind === 'arrive' ? ARRIVED_M : 40) ? nav.state.next.atM : null;
  useEffect(() => {
    if (navOff) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  }, [navOff]);
  useEffect(() => {
    if (turnSoon !== null) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  }, [turnSoon]);
  const [locked, setLocked] = useState(false);
  const [mapFullWanted, setMapFull] = useState(false);
  const mapFull = showMap && mapFullWanted;
  const insets = useSafeAreaInsets();
  const [unlockHint, setUnlockHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Android back: leave the ride screen (the ride keeps recording). Blocked while locked.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!locked) router.navigate('/');
      return true;
    });
    return () => sub.remove();
  }, [locked]);

  useEffect(() => () => {
    if (hintTimer.current) clearTimeout(hintTimer.current);
    if (holdTimer.current) clearTimeout(holdTimer.current);
  }, []);

  // No active ride (finished elsewhere, or opened by mistake): leave, but only if
  // this screen is the one on top, so a stale copy cannot cover the summary.
  const navigation = useNavigation();
  useEffect(() => {
    if (!ride && !finishing && navigation.isFocused()) router.replace('/');
  }, [ride, finishing, navigation]);

  const [pinned, setPinned] = useState<{ icon: 'map-pin' | 'battery-std'; text: string } | null>(null);
  if (!ride) return <View style={s.root} />;

  const m = ride.metrics;
  const paused = ride.state === 'PAUSED';
  const interrupted = serviceRunning === false;
  const quality = gpsQuality(m.lastAccuracyM);
  const batteryPct = battery >= 0 ? Math.round(battery * 100) : null;
  // Portrait and full-screen map draw edge to edge; landscape keeps the padded layout.
  const edgeless = mapFull || !landscape;
  const mapH = Math.round(height * 0.34);

  const onPin = () => {
    if (!ride || !fix) {
      showDialog(t('No GPS position yet'), t('Wait until GPS has a fix, then pin the spot again.'));
      return;
    }
    const id = addSpot(fix.lat, fix.lon, ride.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setPinned({ icon: 'map-pin', text: t('Spot {id} pinned', { id }) });
    setTimeout(() => setPinned(null), 2500);
  };
  const onMapSwitch = (on: boolean) => {
    setMapHint(false);
    setRideMap(on);
    if (on) {
      if (!mapOn) setMapOn(true);
      return;
    }
    setMapFull(false);
    setPinned({ icon: 'battery-std', text: t('Map off · saving battery') });
    setTimeout(() => setPinned(null), 2500);
  };
  const pinButton = locked ? null : <SquareButton key="pin" icon="map-pin" label={t('Pin this spot')} color={colors.primary} onPress={onPin} />;

  const onPause = () => {
    pauseRide();
    refresh();
  };
  const onResume = async () => {
    try {
      if ((await ensurePermissions()) !== 'granted') {
        showDialog(t('Location is needed'), t('Allow location for Mooterio in your phone settings, then tap Resume.'));
        return;
      }
      await resumeRide();
    } catch (e) {
      showDialog(t('Could not resume recording'), String(e));
    }
    refresh();
  };
  const onFinish = () =>
    showDialog(t('Finish ride?'), undefined, [
      { text: t('Keep riding'), style: 'cancel' },
      {
        text: t('Finish'),
        style: 'destructive',
        onPress: async () => {
          setFinishing(true);
          const id = await finishRide();
          setRouteId(null); // the route was for this ride
          if (id) router.replace(`/summary/${id}`);
          else router.replace('/');
        },
      },
    ]);
  // Unlock by holding the lock button (own timer: reliable while the screen re-renders every second).
  const startHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      setUnlockHint(false);
      setLocked(false);
    }, 800);
  };
  const endHold = () => {
    if (!holdTimer.current) return; // already unlocked
    clearTimeout(holdTimer.current);
    holdTimer.current = null;
    showUnlockHint();
  };
  const showUnlockHint = () => {
    setUnlockHint(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setUnlockHint(false), 2000);
  };

  const statusIcons = (
    <View style={s.statusRight}>
      <StatusPill tone={GPS_TONE[quality]} text="GPS" accessibilityLabel={t('GPS {quality}', { quality: t(quality) })} />
      <View style={s.battery} accessible accessibilityLabel={batteryPct === null ? t('Battery unknown') : t('Battery {pct} percent', { pct: batteryPct })}>
        <Icon name="battery-std" size={18} color={colors.primary} />
        <Text style={s.statusText}>{batteryPct !== null ? `${batteryPct}%` : '—'}</Text>
      </View>
    </View>
  );
  const bannerView =
    paused || interrupted ? (
      <View style={[s.banner, interrupted && { backgroundColor: colors.error }]}>
        <Icon name={interrupted ? 'error-outline' : 'pause'} size={20} color={colors.onPrimary} />
        <Text style={s.bannerText}>{interrupted ? t('Recording stopped') : t('Paused')}</Text>
      </View>
    ) : stalled ? (
      <View style={[s.banner, { backgroundColor: colors.error }]} accessibilityLiveRegion="polite">
        <Icon name="error-outline" size={20} color={colors.onPrimary} />
        <Text style={s.bannerText}>{t('No GPS signal')}</Text>
      </View>
    ) : null;
  const navView = route ? <NavBanner nav={nav.state} off={nav.off} units={units} /> : null;
  const speedView = (
    <View style={[s.speedBox, landscape && s.speedBoxLand]} accessible accessibilityLabel={t('Speed {speed}', { speed: `${speedValue(m.currentSpeedMps, units)} ${speedUnit(units)}` })}>
      <Text style={[s.speed, route && s.speedSmall, landscape && showMap && s.speedLand]} numberOfLines={1} adjustsFontSizeToFit>
        {paused ? '0.0' : speedValue(m.currentSpeedMps, units)}
      </Text>
      <Text style={s.speedUnit}>{speedUnit(units)}</Text>
    </View>
  );
  const landStats = (wide: boolean) => {
    const distance = <Stat label={t('Distance')} value={distanceValue(ride.distanceM, units)} unit={distanceUnit(units)} />;
    const time = <Stat label={t('Ride time')} value={duration(ride.movingMs)} />;
    const avg = <Stat label={t('Avg speed')} value={speedValue(averageSpeedMps(ride), units)} unit={speedUnit(units)} />;
    const max = <Stat label={t('Max speed')} value={speedValue(ride.maxSpeedMps || null, units)} unit={speedUnit(units)} />;
    // Without the map there is room for all four side by side.
    return wide ? (
      <View style={s.landStatRow}>
        {distance}
        {time}
        {avg}
        {max}
      </View>
    ) : (
      <View style={s.landStats}>
        <View style={s.landStatRow}>
          {distance}
          {time}
        </View>
        <View style={s.landStatRow}>
          {avg}
          {max}
        </View>
      </View>
    );
  };
  const metricsView = (
    <View style={s.grid}>
      <Metric label={t('Distance')} value={distanceValue(ride.distanceM, units)} unit={distanceUnit(units)} />
      <Metric label={t('Ride time')} value={duration(ride.movingMs)} />
      <Metric label={t('Avg speed')} value={speedValue(averageSpeedMps(ride), units)} unit={speedUnit(units)} />
      <Metric label={t('Max speed')} value={speedValue(ride.maxSpeedMps || null, units)} unit={speedUnit(units)} />
    </View>
  );
  const mapView = (
    <View style={mapFull ? s.mapFull : landscape ? s.mapLand : [s.mapTop, { height: mapH }]}>
      <RideMap segments={segments} route={route?.points} mode="live" style={edgeless ? s.mapEdge : s.mapFill} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={mapFull ? t('Make map small') : t('Show map full screen')}
        onPress={() => setMapFull((v) => !v)}
        hitSlop={8}
        style={({ pressed }) => [
          s.mapToggle,
          edgeless && { top: insets.top + space.s, right: insets.right + space.s },
          pressed && { opacity: 0.6 },
        ]}
      >
        <Icon name={mapFull ? 'minimize' : 'maximize'} size={24} color={colors.text} />
      </Pressable>
      <View
        style={[
          s.mapSwitch,
          // Clear of the sheet (small map) or the ride buttons (full-screen map).
          mapFull
            ? { left: insets.left + space.m, bottom: insets.bottom + space.l + (landscape ? 0 : 64 + space.m) }
            : !landscape && { left: space.l, bottom: SHEET_OVERLAP + space.m },
        ]}
        pointerEvents="box-none"
      >
        <MapSwitch on onChange={onMapSwitch} hint={mapHint && !locked} onHintClose={() => setMapHint(false)} />
      </View>
    </View>
  );
  const mapSwitchOff = <MapSwitch on={false} onChange={onMapSwitch} />;
  // While locked, swallow every touch on the views before it. The buttons are rendered
  // after this, so they stay on top and the lock button keeps receiving touches.
  const lockOverlay = locked ? <Pressable style={s.lockOverlay} onPress={showUnlockHint} accessible={false} /> : null;
  const lockButton = locked ? (
    <SquareButton
      key="locked"
      icon="lock"
      label={t('Screen locked. Press and hold to unlock')}
      color={colors.primary}
      onPressIn={startHold}
      onPressOut={endHold}
    />
  ) : !paused && !interrupted ? (
    // Separate key: the finger that just unlocked must not "tap" this new button on release.
    <SquareButton key="unlocked" icon="lock-open" label={t('Lock screen')} onPress={() => setLocked(true)} />
  ) : null;
  // Landscape: icon-only buttons stacked in a side column.
  const actionButtons = (
    <>
      {locked ? null : paused || interrupted ? (
        <>
          <SquareButton icon="play-arrow" label={t('Resume')} color={colors.primary} onPress={onResume} />
          <SquareButton icon="flag" label={t('Finish ride')} color={colors.error} onPress={onFinish} />
        </>
      ) : (
        <SquareButton icon="pause" label={t('Pause')} color={colors.primary} onPress={onPause} />
      )}
      {pinButton}
      {lockButton}
      {locked && unlockHint ? <Text style={s.landHint}>{t('Hold')}</Text> : null}
    </>
  );

  const portraitActions = (
    <View style={[s.actions, s.actionsFloat, { bottom: insets.bottom + space.m }]}>
      {locked ? (
        <View style={s.lockedHint}>
          <Text style={s.lockedText}>{unlockHint ? t('Hold the lock to unlock') : t('Screen locked')}</Text>
        </View>
      ) : paused || interrupted ? (
        <>
          <Button label={t('Resume')} icon="play-arrow" size="large" onPress={onResume} style={{ flex: 1 }} />
          <SquareButton icon="flag" label={t('Finish ride')} color={colors.error} onPress={onFinish} />
        </>
      ) : (
        <Button label={t('Pause')} icon="pause" size="large" onPress={onPause} style={{ flex: 1 }} />
      )}
      {pinButton}
      {lockButton}
    </View>
  );

  return (
    // Full-screen map: edge to edge (under the status and navigation bars); only the
    // floating controls keep to the safe area.
    <SafeAreaView style={edgeless ? s.rootFull : s.root} edges={edgeless ? [] : undefined}>

      {mapFull ? (
        <View style={s.fullWrap}>
          {mapView}
          {/* Floating info over the map */}
          {/* Light scrim so the status bar icons stay readable over the map */}
          <View style={[s.statusScrim, { height: insets.top }]} pointerEvents="none" />
          <View
            style={[s.fullTop, { top: insets.top + space.s, left: insets.left + space.s, right: insets.right + 56 + space.s }]}
            pointerEvents="box-none"
          >
            {navView ? <View style={s.fullNav}>{navView}</View> : null}
            <View style={s.fullInfo} pointerEvents="none">
              <View style={s.fullSpeedRow}>
                <Text style={s.fullSpeed}>{paused ? '0.0' : speedValue(m.currentSpeedMps, units)}</Text>
                <Text style={s.fullUnit}>{speedUnit(units)}</Text>
              </View>
              <Text style={s.fullSub}>
                {distanceValue(ride.distanceM, units)} {distanceUnit(units)} · {duration(ride.movingMs)}
              </Text>
              {paused || interrupted ? <Text style={[s.fullSub, { color: colors.warning }]}>{interrupted ? t('Stopped') : t('Paused')}</Text> : null}
            </View>
          </View>
          {lockOverlay}
          <View
            style={[
              s.fullActions,
              { right: insets.right + space.m, bottom: insets.bottom + space.l },
              landscape && [s.fullActionsLand, { top: insets.top, bottom: insets.bottom }],
            ]}
          >
            {actionButtons}
          </View>
        </View>
      ) : !showMap && landscape ? (
        // Numbers only, sideways: the numbers get the room the map had.
        <View style={s.landRow}>
          <View style={[s.landInfo, s.landInfoWide]}>
            <View style={s.plainTop}>
              {statusIcons}
              {mapSwitchOff}
            </View>
            {bannerView}
            {navView}
            {speedView}
            {landStats(true)}
          </View>
          {lockOverlay}
          <View style={s.landActions}>{actionButtons}</View>
        </View>
      ) : !showMap ? (
        // Numbers only: the whole screen is the sheet.
        <>
          <View style={[s.plain, { paddingTop: insets.top + space.s, paddingBottom: insets.bottom + 64 + space.l * 2 }]}>
            <View style={s.plainTop}>
              <View style={s.statusBox}>{statusIcons}</View>
              {mapSwitchOff}
            </View>
            {bannerView}
            {navView}
            <View style={s.plainBody}>
              {speedView}
              <Text style={s.speedLabel}>{t('Current speed')}</Text>
              {metricsView}
            </View>
          </View>
          {lockOverlay}
          {portraitActions}
        </>
      ) : landscape ? (
        <View style={s.landRow}>
          <View style={s.landInfo}>
            {statusIcons}
            {bannerView}
            {speedView}
            {landStats(false)}
          </View>
          <View style={s.landMapCol}>
            {navView}
            {mapView}
          </View>
          {lockOverlay}
          <View style={s.landActions}>{actionButtons}</View>
        </View>
      ) : (
        <>
          {/* Map on top, edge to edge (where Home's map is), numbers on a sheet below. */}
          {mapView}
          <View style={[s.scrimTop, { height: insets.top }]} pointerEvents="none" />
          <View
            style={[s.floatTop, { top: insets.top + space.s, left: insets.left + space.l, right: insets.right + space.l + 56 }]}
            pointerEvents="box-none"
          >
            <View style={s.statusBox}>{statusIcons}</View>
            {bannerView}
            {navView ? <View style={s.fullNav}>{navView}</View> : null}
          </View>
          <View style={[s.sheet, { top: mapH - SHEET_OVERLAP, paddingBottom: insets.bottom + 64 + space.l * 2 }]}>
            {speedView}
            <Text style={s.speedLabel}>{t('Current speed')}</Text>
            {metricsView}
          </View>
          {lockOverlay}
          {portraitActions}
        </>
      )}
      {pinned ? (
        <View style={[s.toast, (mapFull || !showMap) && { top: insets.top + 56 }]} pointerEvents="none" accessibilityLiveRegion="polite">
          <Icon name={pinned.icon} size={20} color={colors.onFill} />
          <Text style={s.toastText}>{pinned.text}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** How far the sheet overlaps the bottom of the map. */
const SHEET_OVERLAP = 24;

const useS = themed(() =>
  StyleSheet.create({
    toast: {
      position: 'absolute',
      top: 56,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.fill,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 24,
    },
    toastText: { color: colors.onFill, fontSize: 17, fontWeight: '800' },
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.l },
  status: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.m },
  statusRight: { flexDirection: 'row', alignItems: 'center', gap: space.l },
  battery: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  statusText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  banner: {
    backgroundColor: colors.warning,
    borderRadius: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bannerText: { color: colors.onPrimary, fontWeight: '800' },
  speedBox: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  speed: {
    color: colors.text,
    fontSize: 120,
    lineHeight: 130,
    fontWeight: '900',
    fontStyle: 'italic',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  speedSmall: { fontSize: 84, lineHeight: 92 },
  speedUnit: { color: colors.text, fontSize: 26, fontWeight: '700', marginBottom: 22, marginLeft: 8 },
  speedLabel: { color: colors.text2, textAlign: 'center', fontSize: 15, fontWeight: '600', marginTop: -space.s },
  mapTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  scrimTop: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg + '99' },
  floatTop: { position: 'absolute', gap: space.s, alignItems: 'flex-start' },
  statusBox: { backgroundColor: colors.surface + 'EE', borderRadius: 20, paddingHorizontal: space.m, paddingVertical: 6 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: space.l,
    paddingTop: space.m,
  },
  actionsFloat: { position: 'absolute', left: space.l, right: space.l, paddingVertical: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.l },
  map: { flex: 1, minHeight: 120, marginTop: space.m },
  mapFill: { flex: 1 },
  mapEdge: { flex: 1, borderRadius: 0, borderWidth: 0 },
  rootFull: { flex: 1, backgroundColor: colors.bg },
  statusScrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg + '99' },
  mapToggle: {
    position: 'absolute',
    top: space.s,
    right: space.s,
    backgroundColor: colors.surface + 'E6',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  plain: { flex: 1, paddingHorizontal: space.l, gap: space.s },
  plainTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  plainBody: { flex: 1, justifyContent: 'center' },
  mapSwitch: { position: 'absolute', left: space.s, bottom: space.s },
  landInfoWide: { width: undefined, flex: 1 },
  fullWrap: { flex: 1 },
  mapFull: { ...StyleSheet.absoluteFill },
  fullTop: { position: 'absolute', gap: space.s, alignItems: 'flex-start' },
  fullNav: { alignSelf: 'stretch' },
  fullInfo: {
    backgroundColor: colors.surface + 'E6',
    borderRadius: 14,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fullSpeedRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  fullSpeed: { color: colors.text, fontSize: 48, lineHeight: 54, fontWeight: '900', fontStyle: 'italic', fontVariant: ['tabular-nums'] },
  fullUnit: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 10 },
  fullSub: { color: colors.text2, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  fullActions: { position: 'absolute', flexDirection: 'row', gap: space.m, alignItems: 'center' },
  fullActionsLand: { flexDirection: 'column', top: 0, bottom: 0, justifyContent: 'center' },
  landRow: { flex: 1, flexDirection: 'row', gap: space.m, paddingVertical: space.s },
  landInfo: { width: '40%', gap: space.s, paddingTop: space.s },
  landStats: { gap: space.m },
  landStatRow: { flexDirection: 'row', gap: space.m },
  speedBoxLand: { marginTop: 0, justifyContent: 'flex-start' },
  speedLand: { fontSize: 80, lineHeight: 88 },
  landMapCol: { flex: 1, gap: space.s },
  mapLand: { flex: 1 },
  landActions: { justifyContent: 'center', alignItems: 'center', gap: space.m },
  landHint: { color: colors.text2, fontSize: 12, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.l },
  lockedHint: { flex: 1, alignItems: 'center' },
  lockedText: { color: colors.text2, fontSize: 16, fontWeight: '700' },
  lockOverlay: { ...StyleSheet.absoluteFill },
})
);
