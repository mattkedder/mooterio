import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Animated, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { defaultTitle, isDefaultTitle, deleteRide, getRide, listSavedRides, renameRide } from '../../db/rides';
import * as WebBrowser from 'expo-web-browser';
import { saveFitToFolder, uploadViaWebsite } from '../../connect/upload';
import { BADGES, LEVEL_NAMES, levelMin, levelOf, TIERS } from '../../explore/engine';
import { loadProgress } from '../../explore/store';
import { counts, RECORD_LABEL, records } from '../../metrics/progress';
import { rideNumbers } from '../../metrics/rideNumbers';
import { activityUrl, uploadedActivityId, uploadRideToStrava, useStravaAthlete } from '../../connect/strava';
import { SAMPLE_ID, SAMPLE_RIDE, SAMPLE_TRACK } from '../../sample/sampleRide';
import { rideToRoute } from '../../route/fromRide';
import { routeOfRide, saveRideAsRoute } from '../../route/routes';
import { shareRideFit } from '../../fit/ride';
import { shareRideGpx } from '../../gpx/share';
import { RideMap } from '../../map/RideMap';
import { useTrack } from '../../map/useTrack';
import { averageSpeedMps } from '../../metrics/engine';
import { elevationOf } from '../../metrics/elevation';
import { rideKcal } from '../../metrics/stats';
import { getWeightKg, useUnits } from '../../settings/store';
import { ElevationProfile } from '../../ui/ElevationProfile';
import { useElevationMap } from '../../ui/useElevationMap';
import { Body, Button, Icon, IconButton, ListGroup, ListItem, Stat } from '../../ui/components';
import { distanceUnit, distanceValue, duration, elevationUnit, elevationValue, rideDate, shortDate, speedUnit, speedValue } from '../../ui/format';
import { colors, space, themed } from '../../ui/theme';
import { showDialog } from '../../ui/Dialog';
import { Muter } from '../../ui/Muter';
import { t, tr } from '../../i18n';

/** How far the sheet overlaps the bottom of the map. */
const OVERLAP = 24;

export default function Summary() {
  const s = useS();
  const { id } = useLocalSearchParams<{ id: string }>();
  const rideId = Number(id);
  // The sample ride is not in the database: nothing about it can be edited, shared or counted.
  const sample = id === SAMPLE_ID;
  const ride = useMemo(() => (sample ? SAMPLE_RIDE : getRide(rideId)), [sample, rideId]);
  const [units] = useUnits();
  const [title, setTitle] = useState(ride?.title ?? '');
  const [sharing, setSharing] = useState(false);
  const [athlete] = useStravaAthlete();
  const [stravaId, setStravaId] = useState(() => uploadedActivityId(rideId));
  const [uploading, setUploading] = useState(false);
  const [routeId, setRouteId] = useState<number | null>(null);
  // On every return: the route may have been deleted meanwhile.
  useFocusEffect(useCallback(() => setRouteId(routeOfRide(rideId)), [rideId]));
  const recorded = useTrack(sample ? null : ride?.id);
  const segments = sample ? SAMPLE_TRACK : recorded;
  const elev = useMemo(() => elevationOf(segments, 'gps'), [segments]);
  const em = useElevationMap(segments, elev);
  const weightKg = useMemo(() => getWeightKg(), []);
  const gain = useMemo(() => loadProgress().byRide[rideId] ?? null, [rideId]);
  const newRecords = useMemo(() => records(counts(listSavedRides()).map(rideNumbers)).broken[rideId] ?? [], [rideId]);
  const cleanMax = useMemo(() => (sample ? SAMPLE_RIDE.maxSpeedMps : ride ? rideNumbers(ride).maxSpeedMps : 0), [sample, ride]);
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const mapH = Math.round(winH * 0.42);
  const [scrollY] = useState(() => new Animated.Value(0));
  // View mode: the details sheet over a small map, or the map on its own, full screen.
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setFull(false);
      return true;
    });
    return () => sub.remove();
  }, [full]);
  // Status bar strip: see-through over the map, solid once the sheet slides under it.
  const scrimOpacity = scrollY.interpolate({
    inputRange: [0, Math.max(1, mapH - OVERLAP - insets.top)],
    outputRange: [0.6, 1],
    extrapolate: 'clamp',
  });

  if (!ride) {
    return (
      <SafeAreaView style={s.root}>
        <View style={s.scroll}>
          <Body>{t('This ride no longer exists.')}</Body>
          <Button label={t('Back')} onPress={() => router.replace('/stats')} />
        </View>
      </SafeAreaView>
    );
  }

  const elapsed = ride.endedAt !== null ? ride.endedAt - ride.startedAt : ride.movingMs;
  const close = () => router.replace('/stats');

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await shareRideGpx(ride.id);
    } catch (e) {
      showDialog(t('Could not share GPX'), String(e));
    } finally {
      setSharing(false);
    }
  };

  const onFit = () =>
    showDialog(t('Export FIT'), t('For uploading this ride to Strava, Komoot or Garmin Connect.'), [
      { text: t('Save to folder'), onPress: () => saveFitToFolder(ride.id) },
      { text: t('Share'), onPress: () => shareRideFit(ride.id).catch((e) => showDialog(t('Could not share FIT'), String(e))) },
      { text: t('Cancel'), style: 'cancel' },
    ]);

  const onStrava = async () => {
    if (uploading) return;
    if (stravaId) {
      WebBrowser.openBrowserAsync(activityUrl(stravaId));
      return;
    }
    // Without a Strava API connection (needs a Strava subscription), go through strava.com's upload page.
    if (!athlete) {
      await uploadViaWebsite(ride.id, 'strava');
      return;
    }
    setUploading(true);
    try {
      setStravaId(await uploadRideToStrava(ride.id));
    } catch (e) {
      showDialog(t('Strava upload failed'), e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  const onSaveRoute = () => {
    const saved = routeOfRide(ride.id); // read again: a quick second tap must not save it twice
    if (saved) {
      router.push(`/route/${saved}`);
      return;
    }
    const made = rideToRoute(segments);
    if (!made) {
      showDialog(t('Ride too short'), t('There is not enough track to make a route.'));
      return;
    }
    // "Morning ride" says little in a list of routes: add the date.
    const name = title.trim() && !isDefaultTitle(title.trim(), ride.startedAt) ? title : `${defaultTitle(ride.startedAt)}, ${shortDate(ride.startedAt)}`;
    const newId = saveRideAsRoute(ride.id, name, made.points);
    router.push(`/route/${newId}`);
    if (made.gapM) {
      showDialog(
        t('Part of this ride is missing'),
        t('GPS was off for {distance}. The route has a straight line there, so follow the road instead.', {
          distance: `${distanceValue(made.gapM, units)} ${distanceUnit(units)}`,
        })
      );
    }
  };

  const onKomoot = () => uploadViaWebsite(ride.id, 'komoot');

  const onDelete = () =>
    showDialog(t('Delete this ride?'), t('Copies already shared elsewhere are not affected.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => {
          deleteRide(ride.id);
          close();
        },
      },
    ]);

  const onMenu = () =>
    showDialog(ride.title, undefined, [
      { text: t('Share GPX'), onPress: onShare },
      { text: t('Delete ride'), style: 'destructive', onPress: onDelete },
      { text: t('Cancel'), style: 'cancel' },
    ]);

  return (
    <View style={s.root}>
      {/* The whole track, edge to edge under the status bar. */}
      <RideMap
        segments={segments}
        {...em.map}
        mode="fit"
        style={[s.map, { height: full ? winH : mapH }]}
        fitPadding={
          full
            ? { top: insets.top + 80, right: 76, bottom: insets.bottom + 48, left: 32 }
            : { top: insets.top + 72, right: 32, bottom: OVERLAP + 32, left: 32 }
        }
        creditBottom={full ? insets.bottom + 6 : OVERLAP + 6}
        full={full}
        controlsInset={{ top: insets.top + 72, bottom: insets.bottom + 24 }}
      />

      <Animated.ScrollView
        style={[StyleSheet.absoluteFill, full && s.hidden]}
        contentContainerStyle={{ paddingTop: mapH - OVERLAP }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        <View style={[s.mapArea, { height: mapH - OVERLAP }]} pointerEvents="box-none">
          <View style={[s.top, { top: insets.top + space.s }]}>
            <View style={s.round}>
              <IconButton icon="arrow-back" label={t('Back to stats')} onPress={close} />
            </View>
            <View style={s.right}>
              <View style={s.round}>
                <IconButton icon="maximize" label={t('Full map')} onPress={() => setFull(true)} />
              </View>
              {sample ? null : (
                <View style={s.round}>
                  <IconButton icon="more-vert" label={t('More options')} onPress={onMenu} />
                </View>
              )}
            </View>
          </View>
        </View>

        <View style={[s.sheet, { minHeight: winH - mapH + OVERLAP, paddingBottom: insets.bottom + 120 }]}>
          <View style={s.grabber} />

          <View style={s.meta}>
            <TextInput
              value={title}
              editable={!sample}
              onChangeText={setTitle}
              onEndEditing={() => renameRide(ride.id, title)}
              style={s.title}
              accessibilityLabel={t('Ride title')}
              returnKeyType="done"
              maxLength={60}
            />
            <View style={s.savedRow}>
              <Icon name={sample ? 'info-outline' : 'check-circle'} size={16} color={colors.primary} />
              <Text style={s.date}>
                {sample ? t('Sample ride · not counted in your stats') : t('{date} · {time} total', { date: rideDate(ride.startedAt), time: duration(elapsed) })}
              </Text>
            </View>
          </View>

          {gain?.level ? (
            <Pressable style={({ pressed }) => [s.soft, pressed && { opacity: 0.7 }]} onPress={() => router.push('/levels')} accessibilityRole="button">
              <Muter level={gain.level} size={88} bounce />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.softTitle}>{t('Level up!')}</Text>
                <Text style={s.levelName}>
                  {t('Level {n}', { n: gain.level })} · {tr(levelOf(levelMin(gain.level)).name)}
                </Text>
                {LEVEL_NAMES.some(([from]) => from === gain.level) ? <Text style={s.xpLine}>{t('Si Muter has new gear')}</Text> : null}
              </View>
              <Icon name="chevron-right" color={colors.text2} />
            </Pressable>
          ) : null}

          <Text style={s.distance} accessibilityLabel={`${distanceValue(ride.distanceM, units)} ${distanceUnit(units)}`}>
            {distanceValue(ride.distanceM, units)}
            <Text style={s.distanceUnit}> {distanceUnit(units)}</Text>
          </Text>

          <View style={s.stats}>
            <Stat label={t('Ride time')} value={duration(ride.movingMs)} />
            <Stat label={t('Avg speed')} value={speedValue(averageSpeedMps(ride), units)} unit={speedUnit(units)} />
            <Stat label={t('Max speed')} value={speedValue(cleanMax || null, units)} unit={speedUnit(units)} />
          </View>
          <View style={s.stats}>
            <Stat
              label={t('Climb')}
              value={elev ? elevationValue(elev.summary.gainM, units) : '—'}
              unit={elev ? elevationUnit(units) : undefined}
            />
            <Stat
              label={t('Descent')}
              value={elev ? elevationValue(elev.summary.lossM, units) : '—'}
              unit={elev ? elevationUnit(units) : undefined}
            />
            <Stat
              label={t('Calories')}
              value={weightKg ? String(Math.round(rideKcal(ride.movingMs, ride.distanceM, weightKg))) : '—'}
              unit={weightKg ? 'kcal' : undefined}
            />
          </View>
          {elev ? <ElevationProfile elev={elev} units={units} {...em.profile} /> : null}

          {newRecords.length ? (
            <View style={s.soft} accessible accessibilityLabel={t('New personal record: {list}', { list: newRecords.map((k) => tr(RECORD_LABEL[k])).join(', ') })}>
              <View style={s.softIcon}>
                <Icon name="trophy" size={24} color={colors.onFill} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.softTitle}>{t('New personal record')}</Text>
                <Text style={s.xpLine}>{newRecords.map((k) => tr(RECORD_LABEL[k])).join(' · ')}</Text>
              </View>
            </View>
          ) : null}

          {gain && gain.xp > 0 ? (
            <Pressable style={({ pressed }) => [s.soft, pressed && { opacity: 0.7 }]} onPress={() => router.navigate('/explore')} accessibilityRole="button">
              <Text style={s.xpValue}>+{gain.xp} XP</Text>
              <View style={{ flex: 1, gap: 2 }}>
                {gain.newTiles > 0 ? (
                  <Text style={s.xpLine}>
                    {t('{n} new squares', { n: gain.newTiles })}
                    {gain.newAreas ? ` · ${t(gain.newAreas > 1 ? '{n} new areas' : '{n} new area', { n: gain.newAreas })}` : ''}
                    {gain.newRegions ? ` · ${t(gain.newRegions > 1 ? '{n} new regions' : '{n} new region', { n: gain.newRegions })}` : ''}
                  </Text>
                ) : null}
                {gain.square ? <Text style={s.xpLine}>{t('Max square grew to {size}×{size}', { size: gain.square })}</Text> : null}
                {gain.stops.map((st) => (
                  <Text key={st} style={[s.xpLine, s.xpBadge]}>
                    {t('Journey: reached {place}', { place: tr(st) })}
                  </Text>
                ))}
                {gain.badges.map((b) => (
                  <Text key={`${b.code}${b.tier}`} style={[s.xpLine, s.xpBadge]}>
                    {t('Badge: {name} · {tier}', { name: tr(BADGES.find((x) => x.code === b.code)?.name ?? ''), tier: tr(TIERS[b.tier - 1]) })}
                  </Text>
                ))}
                {!gain.newTiles && !gain.square && !gain.stops.length && !gain.badges.length ? <Text style={s.xpLine}>{t('Ride completed')}</Text> : null}
              </View>
              <Icon name="chevron-right" color={colors.text2} />
            </Pressable>
          ) : null}

          {ride.gapCount > 0 ? (
            <ListGroup tone="warning">
              <ListItem
                icon="gps-off"
                tone="warning"
                label={t('GPS lost')}
                value={`${ride.gapCount}×`}
                valueTone="warning"
                onPress={() => showDialog(t('GPS was lost'), t('Gaps longer than 30 seconds are not counted in distance.'))}
              />
            </ListGroup>
          ) : null}

          {sample ? null : (
          <ListGroup>
            <ListItem
              icon="route"
              label={routeId ? t('Saved as route') : t('Save as route')}
              value={routeId ? t('Open') : undefined}
              onPress={onSaveRoute}
            />
            <ListItem icon="share" label={t('Share image')} onPress={() => router.push(`/share/${ride.id}`)} />
            <ListItem
              icon="upload"
              label={t('Upload to Strava')}
              logo="strava"
              value={uploading ? t('Uploading…') : stravaId ? t('✓ Uploaded') : athlete ? t('Upload') : t('Save & open')}
              valueTone={stravaId ? 'good' : undefined}
              onPress={onStrava}
            />
            <ListItem icon="file-download" label={t('Upload to Komoot')} logo="komoot" value={t('Save & open')} onPress={onKomoot} />
            <ListItem icon="file-download" label={t('Export GPX')} value={sharing ? '…' : undefined} onPress={onShare} />
            <ListItem icon="file-download" label={t('Export FIT')} onPress={onFit} />
          </ListGroup>
          )}
        </View>
      </Animated.ScrollView>

      <Animated.View style={[s.scrim, { height: insets.top, opacity: scrimOpacity }, full && s.hidden]} pointerEvents="none" />

      {full ? (
        <View style={[s.top, { top: insets.top + space.s }]} pointerEvents="box-none">
          <View style={s.round}>
            <IconButton icon="minimize" label={t('Back to details')} onPress={() => setFull(false)} />
          </View>
        </View>
      ) : null}

      <View style={[s.footer, { paddingBottom: insets.bottom + space.m }, full && s.hidden]}>
        <Button label={t('Done')} icon="check" size="large" onPress={close} />
      </View>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    hidden: { display: 'none' },
    right: { flexDirection: 'row', gap: space.s },
    scroll: { padding: space.l, gap: space.l },
    map: { position: 'absolute', top: 0, left: 0, right: 0, borderRadius: 0, borderWidth: 0 },
    mapArea: { position: 'absolute', top: 0, left: 0, right: 0 },
    top: { position: 'absolute', left: space.m, right: space.m, flexDirection: 'row', justifyContent: 'space-between' },
    round: { backgroundColor: colors.surface + 'EE', borderRadius: 24 },
    sheet: {
      backgroundColor: colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: space.l,
      gap: space.l,
    },
    grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: space.s },
    meta: { gap: 4 },
    title: { color: colors.text, fontSize: 24, fontWeight: '800', padding: 0 },
    savedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    date: { color: colors.text2, fontSize: 14 },
    distance: { color: colors.text, fontSize: 64, fontWeight: '900', fontStyle: 'italic', marginTop: -space.s },
    distanceUnit: { fontSize: 28, fontStyle: 'normal', fontWeight: '700' },
    stats: { flexDirection: 'row', gap: space.m },
    soft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.m,
      padding: space.m,
      borderRadius: 16,
      backgroundColor: colors.soft,
    },
    softIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
    softTitle: { color: colors.onSoft, fontSize: 17, fontWeight: '900' },
    levelName: { color: colors.text, fontSize: 17, fontWeight: '800' },
    xpValue: { color: colors.onSoft, fontSize: 28, fontWeight: '900', fontStyle: 'italic' },
    xpLine: { color: colors.text, fontSize: 15, fontWeight: '600' },
    xpBadge: { color: colors.onSoft, fontWeight: '800' },
    scrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
    footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, paddingTop: space.m, backgroundColor: colors.bg },
  })
);
