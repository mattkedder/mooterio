import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Wordmark } from '../../ui/Brand';
import { isBatteryOptimized } from '../../battery/battery';
import { MapPreview } from '../../map/MapPreview';
import { ensurePermissions, finishRide, resumeRide, startRide } from '../../recording/rideService';
import { getRoute, useActiveRouteId } from '../../route/routes';
import { getGoalM, useUnits } from '../../settings/store';
import { listSavedRides } from '../../db/rides';
import { consistency, goalProgress } from '../../metrics/progress';
import { GoalCard } from '../../ui/GoalCard';
import { Button, Card, Icon, ListGroup, ListItem, StatusPill, type Tone } from '../../ui/components';
import { distanceUnit, distanceValue, gpsQuality, type GpsQuality } from '../../ui/format';
import { colors, radius, space, themed } from '../../ui/theme';
import { useActiveRide } from '../../ui/useActiveRide';
import { showDialog } from '../../ui/Dialog';

const GPS_PILL: Record<GpsQuality, string> = {
  searching: 'Searching GPS',
  good: 'GPS Ready',
  fair: 'GPS Fair',
  weak: 'GPS Weak',
};
const GPS_TONE: Record<GpsQuality, Tone> = { searching: 'muted', good: 'good', fair: 'warning', weak: 'error' };

export default function Home() {
  const s = useS();
  const { ride, serviceRunning, refresh } = useActiveRide(2000);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [batteryOptimized, setBatteryOptimized] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [permAsked, setPermAsked] = useState(0); // bumps to restart the GPS preview after granting
  const [units] = useUnits();
  const [routeId, , reloadRoute] = useActiveRouteId();
  const route = routeId ? getRoute(routeId) : null;
  useFocusEffect(reloadRoute);
  const loadWeek = () => {
    const rides = listSavedRides();
    const now = Date.now();
    return { goal: goalProgress(rides, getGoalM(), now), streak: consistency(rides, now).streak };
  };
  const [week, setWeek] = useState(loadWeek);
  useFocusEffect(useCallback(() => setWeek(loadWeek()), []));
  const rideOpened = useRef(false);

  /** Opens the ride screen at most once per visit to Home. */
  const openRide = useCallback(() => {
    if (rideOpened.current) return;
    rideOpened.current = true;
    router.push('/ride');
  }, []);

  // Coming back to the app (e.g. from the notification) during a ride: go straight to it.
  useEffect(() => {
    if (!busy && ride && serviceRunning) openRide();
  }, [busy, ride, serviceRunning, openRide]);

  // GPS preview only while this screen is visible and permission already exists.
  useFocusEffect(
    useCallback(() => {
      rideOpened.current = false; // back on Home: allow opening the ride screen again
      let sub: Location.LocationSubscription | null = null;
      let cancelled = false;
      (async () => {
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
    }, [permAsked])
  );

  const onStart = async () => {
    setBusy(true);
    try {
      const perm = await ensurePermissions();
      if (perm === 'services-off') {
        showDialog('Location is off', 'Turn on Location in your phone settings to record a ride.');
        return;
      }
      if (perm !== 'granted') {
        showDialog(
          'Location permission needed',
          'Mooterio only uses your location while you record a ride.',
          perm === 'blocked'
            ? [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open settings', onPress: () => Linking.openSettings() },
              ]
            : [{ text: 'OK' }]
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
      showDialog('Could not start recording', String(e));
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
      showDialog('Location is off', 'Turn on Location in your phone settings.');
    } else if (perm === 'blocked') {
      showDialog('Location permission needed', undefined, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
    }
  };

  const onRecover = async () => {
    try {
      await resumeRide();
      openRide();
    } catch (e) {
      showDialog('Could not resume recording', String(e));
    }
  };

  const onFinishInterrupted = () =>
    showDialog('Finish and save this ride?', 'Everything recorded so far is kept.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Finish',
        onPress: async () => {
          const id = await finishRide();
          refresh();
          if (id) router.push(`/summary/${id}`);
        },
      },
    ]);

  const quality: GpsQuality = hasPermission ? gpsQuality(accuracy) : 'searching';
  const interrupted = ride !== null && serviceRunning === false;

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.header}>
          <Wordmark size={30} />
          {hasPermission ? <StatusPill tone={GPS_TONE[quality]} text={GPS_PILL[quality]} /> : null}
        </View>

        {hasPermission ? (
          <MapPreview />
        ) : (
          <Pressable
            style={({ pressed }) => [s.hero, pressed && { opacity: 0.8 }]}
            onPress={onShowMap}
            accessibilityRole="button"
            accessibilityLabel="Show map. Allows location access."
          >
            <View style={s.pin}>
              <Icon name="directions-bike" size={40} color={colors.onPrimary} />
            </View>
            <View style={s.mapHint}>
              <Icon name="gps-fixed" size={16} color={colors.primary} />
              <Text style={s.mapHintText}>Show map</Text>
            </View>
          </Pressable>
        )}

        <Text style={s.title}>{ride ? 'Ride in progress' : 'Ready to ride?'}</Text>

        {interrupted ? (
          <Card tone="error">
            <View style={s.row}>
              <Icon name="error-outline" color={colors.error} />
              <Text style={s.cardTitle}>Recording stopped</Text>
            </View>
            <Button label="Resume" icon="play-arrow" onPress={onRecover} />
            <Button label="Finish & save" icon="flag" variant="secondary" onPress={onFinishInterrupted} />
          </Card>
        ) : null}

        {!ride ? (
          <ListGroup>
            <ListItem
              icon="gps-fixed"
              label="GPS accuracy"
              value={hasPermission ? (accuracy !== null ? `±${Math.round(accuracy)} m` : '…') : '—'}
              valueTone={hasPermission ? GPS_TONE[quality] : undefined}
            />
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
                label="Battery saving"
                value="On"
                valueTone="warning"
                onPress={() => router.push('/battery')}
              />
            ) : null}
          </ListGroup>
        ) : null}

        {ride && !interrupted ? (
          <Button label="Back to ride" icon="directions-bike" size="large" onPress={openRide} />
        ) : !ride ? (
          <Button label={busy ? 'Starting…' : 'Start ride'} icon="play-arrow" size="large" onPress={onStart} disabled={busy} />
        ) : null}

        {!ride ? <GoalCard goal={week.goal} streak={week.streak} units={units} onChange={() => setWeek(loadWeek())} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.l, gap: space.l },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: {
    height: 200,
    borderRadius: radius.l,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pin: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.m },
  mapHintText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  title: { color: colors.text, fontSize: 30, fontWeight: '800' },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
})
);
