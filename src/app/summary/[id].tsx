import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteRide, getRide, listSavedRides, renameRide } from '../../db/rides';
import * as WebBrowser from 'expo-web-browser';
import { uploadViaWebsite } from '../../connect/upload';
import { BADGES, TIERS } from '../../explore/engine';
import { loadProgress } from '../../explore/store';
import { counts, RECORD_LABEL, records } from '../../metrics/progress';
import { rideNumbers } from '../../metrics/rideNumbers';
import { activityUrl, uploadedActivityId, uploadRideToStrava, useStravaAthlete } from '../../connect/strava';
import { shareRideGpx } from '../../gpx/share';
import { RideMap } from '../../map/RideMap';
import { useTrack } from '../../map/useTrack';
import { averageSpeedMps } from '../../metrics/engine';
import { elevationOf } from '../../metrics/elevation';
import { rideKcal } from '../../metrics/stats';
import { getWeightKg, useUnits } from '../../settings/store';
import { ElevationChart } from '../../ui/ElevationChart';
import { Body, Button, Icon, IconButton, ListGroup, ListItem, Stat } from '../../ui/components';
import { distanceUnit, distanceValue, duration, elevationUnit, elevationValue, rideDate, speedUnit, speedValue } from '../../ui/format';
import { colors, space, themed } from '../../ui/theme';
import { showDialog } from '../../ui/Dialog';

export default function Summary() {
  const s = useS();
  const { id } = useLocalSearchParams<{ id: string }>();
  const rideId = Number(id);
  const ride = useMemo(() => getRide(rideId), [rideId]);
  const [units] = useUnits();
  const [title, setTitle] = useState(ride?.title ?? '');
  const [sharing, setSharing] = useState(false);
  const [athlete] = useStravaAthlete();
  const [stravaId, setStravaId] = useState(() => uploadedActivityId(rideId));
  const [uploading, setUploading] = useState(false);
  const segments = useTrack(ride?.id);
  const elev = useMemo(() => elevationOf(segments, 'gps'), [segments]);
  const weightKg = useMemo(() => getWeightKg(), []);
  const gain = useMemo(() => loadProgress().byRide[rideId] ?? null, [rideId]);
  const newRecords = useMemo(() => records(counts(listSavedRides()).map(rideNumbers)).broken[rideId] ?? [], [rideId]);
  const cleanMax = useMemo(() => (ride ? rideNumbers(ride).maxSpeedMps : 0), [ride]);

  if (!ride) {
    return (
      <SafeAreaView style={s.root}>
        <View style={s.scroll}>
          <Body>This ride no longer exists.</Body>
          <Button label="Back" onPress={() => router.replace('/stats')} />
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
      showDialog('Could not share GPX', String(e));
    } finally {
      setSharing(false);
    }
  };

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
      showDialog('Strava upload failed', e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  const onKomoot = () => uploadViaWebsite(ride.id, 'komoot');

  const onDelete = () =>
    showDialog('Delete this ride?', 'Copies already shared elsewhere are not affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteRide(ride.id);
          close();
        },
      },
    ]);

  const onMenu = () =>
    showDialog(ride.title, undefined, [
      { text: 'Share GPX', onPress: onShare },
      { text: 'Delete ride', style: 'destructive', onPress: onDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon="arrow-back" label="Back to stats" onPress={close} />
        <View style={s.saved}>
          <Icon name="check-circle" color={colors.primary} />
          <Text style={s.savedText}>Ride saved</Text>
        </View>
        <IconButton icon="more-vert" label="More options" onPress={onMenu} />
      </View>

      <ScrollView contentContainerStyle={s.scroll}>
        <RideMap segments={segments} mode="fit" style={s.map} />

        <Text style={s.distance} accessibilityLabel={`${distanceValue(ride.distanceM, units)} ${distanceUnit(units)}`}>
          {distanceValue(ride.distanceM, units)}
          <Text style={s.distanceUnit}> {distanceUnit(units)}</Text>
        </Text>

        <View style={s.stats}>
          <Stat label="RIDE TIME" value={duration(ride.movingMs)} />
          <Stat label="AVG SPEED" value={speedValue(averageSpeedMps(ride), units)} unit={speedUnit(units)} />
          <Stat label="MAX SPEED" value={speedValue(cleanMax || null, units)} unit={speedUnit(units)} />
        </View>
        <View style={s.stats}>
          <Stat
            label="CLIMB"
            value={elev ? elevationValue(elev.summary.gainM, units) : '—'}
            unit={elev ? elevationUnit(units) : undefined}
          />
          <Stat
            label="DESCENT"
            value={elev ? elevationValue(elev.summary.lossM, units) : '—'}
            unit={elev ? elevationUnit(units) : undefined}
          />
          <Stat
            label="CALORIES"
            value={weightKg ? String(Math.round(rideKcal(ride.movingMs, ride.distanceM, weightKg))) : '—'}
            unit={weightKg ? 'kcal' : undefined}
          />
        </View>
        {elev ? <ElevationChart profile={elev.profile} units={units} /> : null}

        <View style={s.meta}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            onEndEditing={() => renameRide(ride.id, title)}
            style={s.title}
            accessibilityLabel="Ride title"
            returnKeyType="done"
            maxLength={60}
          />
          <Text style={s.date}>
            {rideDate(ride.startedAt)} · {duration(elapsed)} total
          </Text>
        </View>

        {newRecords.length ? (
          <View style={s.record} accessible accessibilityLabel={`New personal record: ${newRecords.map((k) => RECORD_LABEL[k]).join(', ')}`}>
            <Icon name="trophy" size={28} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={s.recordTitle}>New personal record!</Text>
              <Text style={s.xpLine}>{newRecords.map((k) => RECORD_LABEL[k]).join(' · ')}</Text>
            </View>
          </View>
        ) : null}

        {gain && gain.xp > 0 ? (
          <Pressable style={s.xp} onPress={() => router.navigate('/explore')} accessibilityRole="button">
            <Text style={s.xpValue}>+{gain.xp} XP</Text>
            <View style={{ flex: 1, gap: 2 }}>
              {gain.newTiles > 0 ? (
                <Text style={s.xpLine}>
                  {gain.newTiles} new squares
                  {gain.newAreas ? ` · ${gain.newAreas} new ${gain.newAreas > 1 ? 'areas' : 'area'}` : ''}
                  {gain.newRegions ? ` · ${gain.newRegions} new ${gain.newRegions > 1 ? 'regions' : 'region'}` : ''}
                </Text>
              ) : null}
              {gain.square ? <Text style={s.xpLine}>Max square grew to {gain.square}×{gain.square}</Text> : null}
              {gain.stops.map((st) => (
                <Text key={st} style={[s.xpLine, s.xpBadge]}>
                  Journey: reached {st}
                </Text>
              ))}
              {gain.badges.map((b) => (
                <Text key={`${b.code}${b.tier}`} style={[s.xpLine, s.xpBadge]}>
                  Badge: {BADGES.find((x) => x.code === b.code)?.name} · {TIERS[b.tier - 1]}
                </Text>
              ))}
              {!gain.newTiles && !gain.square && !gain.stops.length && !gain.badges.length ? <Text style={s.xpLine}>Ride completed</Text> : null}
            </View>
            <Icon name="chevron-right" color={colors.text2} />
          </Pressable>
        ) : null}

        {ride.gapCount > 0 ? (
          <ListGroup tone="warning">
            <ListItem
              icon="gps-off"
              tone="warning"
              label="GPS lost"
              value={`${ride.gapCount}×`}
              valueTone="warning"
              onPress={() => showDialog('GPS was lost', 'Gaps longer than 30 seconds are not counted in distance.')}
            />
          </ListGroup>
        ) : null}

        <ListGroup>
          <ListItem icon="share" label="Share image" onPress={() => router.push(`/share/${ride.id}`)} />
          <ListItem
            icon="upload"
            label="Upload to Strava"
            logo="strava"
            value={uploading ? 'Uploading…' : stravaId ? '✓ Uploaded' : athlete ? 'Upload' : 'Save & open'}
            valueTone={stravaId ? 'good' : undefined}
            onPress={onStrava}
          />
          <ListItem icon="file-download" label="Upload to Komoot" logo="komoot" value="Save & open" onPress={onKomoot} />
          <ListItem icon="file-download" label="Export GPX" value={sharing ? '…' : undefined} onPress={onShare} />
        </ListGroup>
      </ScrollView>

      <View style={s.footer}>
        <Button label="Done" icon="check" size="large" onPress={close} />
      </View>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingTop: space.s },
  saved: { flexDirection: 'row', alignItems: 'center', gap: space.s, flex: 1 },
  savedText: { color: colors.text, fontSize: 22, fontWeight: '800' },
  scroll: { padding: space.l, gap: space.l },
  map: { height: 220 },
  distance: { color: colors.text, fontSize: 64, fontWeight: '900', fontStyle: 'italic' },
  distanceUnit: { fontSize: 28, fontStyle: 'normal', fontWeight: '700' },
  stats: { flexDirection: 'row', gap: space.m },
  meta: { gap: 2 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', padding: 0 },
  date: { color: colors.text2, fontSize: 14 },
  footer: { padding: space.l },
  xp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.m,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  xpValue: { color: colors.primary, fontSize: 28, fontWeight: '900', fontStyle: 'italic' },
  xpLine: { color: colors.text, fontSize: 15, fontWeight: '600' },
  xpBadge: { color: colors.primary, fontWeight: '800' },
  record: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.m,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  recordTitle: { color: colors.primary, fontSize: 18, fontWeight: '900' },
})
);
