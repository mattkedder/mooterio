import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wordmark } from '../../ui/Brand';
import { isBatteryOptimized } from '../../battery/battery';
import { MapPreview } from '../../map/MapPreview';
import { ensurePermissions, finishRide, resumeRide, startRide } from '../../recording/rideService';
import { getRoute, useActiveRouteId } from '../../route/routes';
import { getGoalM, useUnits } from '../../settings/store';
import { listSavedRides } from '../../db/rides';
import { SAMPLE_ID, SAMPLE_RIDE } from '../../sample/sampleRide';
import { consistency, goalProgress } from '../../metrics/progress';
import { riderScore } from '../../plan/body';
import { isCurrent, planYear, yearProgress } from '../../plan/plan';
import { usePlan } from '../../plan/store';
import { SetGoalCard, YearCard } from '../../plan/YearCard';
import { levelOf } from '../../explore/engine';
import { useProgress } from '../../explore/store';
import { Muter } from '../../ui/Muter';
import { GoalCard } from '../../ui/GoalCard';
import { Button, Card, Icon, ListGroup, ListItem, StatusPill, type Tone } from '../../ui/components';
import { clock, distanceUnit, distanceValue, gpsQuality, sinceText, type GpsQuality } from '../../ui/format';
import { colors, radius, space, themed } from '../../ui/theme';
import { useActiveRide } from '../../ui/useActiveRide';
import { useAppActive } from '../../ui/useAppActive';
import { showDialog } from '../../ui/Dialog';
import { t, tr, type TextKey } from '../../i18n';

const GPS_PILL: Record<GpsQuality, TextKey> = {
  searching: 'Searching GPS',
  good: 'GPS ready',
  fair: 'GPS fair',
  weak: 'GPS weak',
};
/** How far the sheet overlaps the bottom of the map. */
const OVERLAP = 24;
/** Demo build (screenshots): show the map at a fixed spot in BSD without asking for location. */
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
const DEMO_CENTER: [number, number] = [106.653, -6.3017];
const GPS_TONE: Record<GpsQuality, Tone> = { searching: 'muted', good: 'good', fair: 'warning', weak: 'error' };

export default function Home() {
  const s = useS();
  const { ride, serviceRunning, interruption, now, refresh } = useActiveRide(2000);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [batteryOptimized, setBatteryOptimized] = useState<boolean | null>(null);
  const cutOff = interruption !== null; // ask first, don't jump back into an old ride
  const [busy, setBusy] = useState(false);
  const [permAsked, setPermAsked] = useState(0); // bumps to restart the GPS preview after granting
  const [units] = useUnits();
  const [routeId, , reloadRoute] = useActiveRouteId();
  const route = routeId ? getRoute(routeId) : null;
  useFocusEffect(reloadRoute);
  const loadWeek = () => {
    const rides = listSavedRides();
    const now = Date.now();
    return { rides, now, goal: goalProgress(rides, getGoalM(), now), streak: consistency(rides, now).streak, last: rides[0] ?? null };
  };
  const [week, setWeek] = useState(loadWeek);
  const savedPlan = usePlan();
  const plan = savedPlan && isCurrent(savedPlan, week.now) ? savedPlan : null;
  useFocusEffect(useCallback(() => setWeek(loadWeek()), []));
  const rideOpened = useRef(false);
  // Home stays loaded under the ride screen for the whole ride: its map must not keep running there.
  const [underRide, setUnderRide] = useState(false);
  const appActive = useAppActive();
  const progress = useProgress();
  const level = levelOf(progress.xp);
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const mapH = Math.round(winH * 0.42);
  const [scrollY] = useState(() => new Animated.Value(0));
  // Status bar strip: see-through over the map, solid once the sheet slides under it.
  const scrimOpacity = scrollY.interpolate({
    inputRange: [0, Math.max(1, mapH - OVERLAP - insets.top)],
    outputRange: [0.6, 1],
    extrapolate: 'clamp',
  });

  /** Opens the ride screen at most once per visit to Home. */
  const openRide = useCallback(() => {
    if (rideOpened.current) return;
    rideOpened.current = true;
    setUnderRide(true);
    router.push('/ride');
  }, []);

  // Coming back to the app (e.g. from the notification) during a ride: go straight to it.
  useEffect(() => {
    if (!busy && ride && serviceRunning && !cutOff) openRide();
  }, [busy, ride, serviceRunning, cutOff, openRide]);

  // GPS preview only while this screen is visible and permission already exists.
  useFocusEffect(
    useCallback(() => {
      rideOpened.current = false; // back on Home: allow opening the ride screen again
      setUnderRide(false);
      let sub: Location.LocationSubscription | null = null;
      let cancelled = false;
      (async () => {
        if (!appActive) return; // screen off: no GPS just for the preview
        isBatteryOptimized().then((v) => !cancelled && setBatteryOptimized(v));
        const perm = await Location.getForegroundPermissionsAsync();
        if (cancelled) return;
        setHasPermission(perm.status === 'granted');
        if (perm.status !== 'granted') return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 0 },
          (l) => setAccuracy(l.coords.accuracy)
        );
        if (cancelled) sub.remove();
      })();
      return () => {
        cancelled = true;
        sub?.remove();
      };
      // permAsked: re-run this effect right after the user grants location from the map card.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [permAsked, appActive])
  );

  const onStart = async () => {
    setBusy(true);
    try {
      const perm = await ensurePermissions();
      if (perm === 'services-off') {
        showDialog(t('Location is off'), t('Turn on Location in your phone settings to record a ride.'));
        return;
      }
      if (perm !== 'granted') {
        showDialog(
          t('Location permission needed'),
          t('Mooterio only uses your location while you record a ride.'),
          perm === 'blocked'
            ? [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Open settings'), onPress: () => Linking.openSettings() },
              ]
            : [{ text: t('OK') }]
        );
        return;
      }
      setHasPermission(true);
      if (await isBatteryOptimized()) {
        router.push('/battery');
        return;
      }
      await startRide();
      openRide();
    } catch (e) {
      showDialog(t('Could not start recording'), String(e));
    } finally {
      setBusy(false);
    }
  };

  const onShowMap = async () => {
    const perm = await ensurePermissions();
    if (perm === 'granted') {
      setHasPermission(true);
      setPermAsked((n) => n + 1);
    } else if (perm === 'services-off') {
      showDialog(t('Location is off'), t('Turn on Location in your phone settings.'));
    } else if (perm === 'blocked') {
      showDialog(t('Location permission needed'), undefined, [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Open settings'), onPress: () => Linking.openSettings() },
      ]);
    }
  };

  const onRecover = async () => {
    try {
      if ((await ensurePermissions()) !== 'granted') {
        showDialog(t('Location is needed'), t('Allow location for Mooterio in your phone settings, then try again.'));
        return;
      }
      await resumeRide();
      openRide();
    } catch (e) {
      showDialog(t('Could not resume recording'), String(e));
    }
  };

  const onFinishInterrupted = () =>
    showDialog(t('Finish and save this ride?'), interruption
      ? t('It is saved as it was at {time}.', { time: clock(interruption.lastAt) })
      : t('Everything recorded so far is kept.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Finish'),
        onPress: async () => {
          const id = await finishRide();
          refresh();
          if (id) router.push(`/summary/${id}`);
        },
      },
    ]);

  const showMap = hasPermission || DEMO;
  const shownAccuracy = DEMO ? 4 : accuracy;
  const quality: GpsQuality = showMap ? gpsQuality(shownAccuracy) : 'searching';
  const interrupted = ride !== null && (cutOff || serviceRunning === false);

  const gpsText = showMap
    ? `${t(GPS_PILL[quality])}${shownAccuracy !== null && quality !== 'searching' ? ` · ±${Math.round(shownAccuracy)} m` : ''}`
    : null;

  return (
    <View style={s.root}>
      {/* Map behind everything, edge to edge under the status bar. */}
      {showMap ? (
        <View style={[s.mapBox, { height: mapH }]}>
          {underRide ? null : (
            <MapPreview height={mapH} edge creditBottom={OVERLAP + 6} fixedCenter={DEMO ? DEMO_CENTER : undefined} />
          )}
        </View>
      ) : (
        <View style={[s.hero, { height: mapH, paddingTop: insets.top }]}>
          <View style={s.pin}>
            <Icon name="directions-bike" size={40} color={colors.onFill} />
          </View>
          <View style={s.mapHint}>
            <Icon name="gps-fixed" size={16} color={colors.primary} />
            <Text style={s.mapHintText}>{t('Show map')}</Text>
          </View>
        </View>
      )}

      <Animated.ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{ paddingTop: mapH - OVERLAP }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        {/* Over the map: header scrolls away with it; without permission, tap to show the map. */}
        <Pressable
          style={[s.mapTap, { top: 0, height: mapH - OVERLAP }]}
          onPress={showMap ? undefined : onShowMap}
          disabled={!!showMap}
          accessibilityRole={showMap ? undefined : 'button'}
          accessibilityLabel={showMap ? undefined : t('Show map. Allows location access.')}
        >
          <View style={[s.header, { top: insets.top + space.s }]} pointerEvents="none">
            <Wordmark size={28} />
            {gpsText ? (
              <View style={s.pillBox}>
                <StatusPill tone={GPS_TONE[quality]} text={gpsText} />
              </View>
            ) : null}
          </View>
        </Pressable>
        <View style={[s.sheet, { minHeight: winH - mapH + OVERLAP }]}>
          <View style={s.grabber} />

          {interrupted ? (
            <Card tone="error">
              <View style={s.row}>
                <Icon name="error-outline" color={colors.error} />
                <Text style={s.cardTitle}>{interruption ? t('Continue this ride?') : t('Recording stopped')}</Text>
              </View>
              {interruption && ride ? (
                <Text style={s.cutOffText}>
                  {t('Stopped {when} · {distance}', {
                    when: sinceText(interruption.lastAt, now),
                    distance: `${distanceValue(interruption.metrics.distanceM, units)} ${distanceUnit(units)}`,
                  })}
                </Text>
              ) : null}
              <Button label={interruption ? t('Continue') : t('Resume')} icon="play-arrow" onPress={onRecover} />
              <Button label={t('Finish & save')} icon="flag" variant="secondary" onPress={onFinishInterrupted} />
            </Card>
          ) : null}

          {ride && !interrupted ? (
            <Button label={t('Back to ride')} icon="directions-bike" size="large" onPress={openRide} />
          ) : !ride ? (
            <Button label={busy ? t('Starting…') : t('Start ride')} icon="play-arrow" size="large" onPress={onStart} disabled={busy} />
          ) : null}

          {!ride && plan ? <YearCard plan={plan} progress={yearProgress(week.rides, plan, week.now)} rider={riderScore(week.rides, week.now)} units={units} /> : null}
          {!ride && !plan ? <SetGoalCard year={planYear(week.now)} /> : null}

          {!ride ? <GoalCard goal={week.goal} streak={week.streak} units={units} onChange={() => setWeek(loadWeek())} /> : null}

          {!ride ? (
            <View style={s.quick}>
              <Pressable
                style={({ pressed }) => [s.quickItem, pressed && s.pressed]}
                onPress={() => router.push(`/summary/${week.last?.id ?? SAMPLE_ID}`)}
                accessibilityRole="button"
              >
                <Text style={s.quickLabel}>{week.last ? t('Last ride') : t('Sample ride')}</Text>
                <Text style={s.quickValue}>
                  {distanceValue((week.last ?? SAMPLE_RIDE).distanceM, units)} {distanceUnit(units)}
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [s.quickItem, s.quickLevel, pressed && s.pressed]}
                onPress={() => router.navigate('/explore')}
                accessibilityRole="button"
              >
                <Muter level={level.n} size={44} />
                <View style={{ flex: 1 }}>
                <Text style={s.quickLabel}>{t('Level {n}', { n: level.n })}</Text>
                <Text style={s.quickName} numberOfLines={2}>
                  {tr(level.name)}
                </Text>
                </View>
              </Pressable>
            </View>
          ) : null}

          {!ride && (route || batteryOptimized) ? (
            <ListGroup>
              {route ? (
                <ListItem
                  icon="navigation"
                  label={route.name}
                  value={`${distanceValue(route.lengthM, units)} ${distanceUnit(units)}`}
                  valueTone="good"
                  onPress={() => router.push(`/route/${route.id}`)}
                />
              ) : null}
              {batteryOptimized ? (
                <ListItem
                  icon="battery-alert"
                  tone="warning"
                  label={t('Battery saving')}
                  value={t('On')}
                  valueTone="warning"
                  onPress={() => router.push('/battery')}
                />
              ) : null}
            </ListGroup>
          ) : null}
        </View>
      </Animated.ScrollView>

      <Animated.View style={[s.scrim, { height: insets.top, opacity: scrimOpacity }]} pointerEvents="none" />
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    mapBox: { position: 'absolute', top: 0, left: 0, right: 0 },
    hero: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mapTap: { position: 'absolute', left: 0, right: 0 },
    pin: {
      width: 84,
      height: 84,
      borderRadius: 42,
      backgroundColor: colors.fill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mapHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.m, marginBottom: OVERLAP },
    mapHintText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
    sheet: {
      backgroundColor: colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: space.l,
      paddingBottom: space.xl,
      gap: space.l,
    },
    grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: space.s },
    quick: { flexDirection: 'row', gap: space.m },
    quickItem: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.l, paddingVertical: space.m, paddingHorizontal: space.l },
    pressed: { opacity: 0.7 },
    quickName: { color: colors.text, fontSize: 16, lineHeight: 20, fontWeight: '800' },
    quickLevel: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m },
    quickLabel: { color: colors.text2, fontSize: 14 },
    quickValue: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 2 },
    scrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
    header: {
      position: 'absolute',
      left: space.l,
      right: space.l,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    pillBox: { backgroundColor: colors.surface + 'EE', borderRadius: 20, paddingHorizontal: space.m, paddingVertical: 6 },
    cutOffText: { color: colors.text2, fontSize: 15 },
    cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  })
);
