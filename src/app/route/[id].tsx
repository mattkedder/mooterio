import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RideMap } from '../../map/RideMap';
import { elevationOf } from '../../metrics/elevation';
import { deleteRoute, getRoute, loadRoute, renameRoute, useActiveRouteId } from '../../route/routes';
import { useUnits } from '../../settings/store';
import { Body, Button, IconButton, Stat } from '../../ui/components';
import { ElevationChart } from '../../ui/ElevationChart';
import { distanceUnit, distanceValue, duration, elevationUnit, elevationValue } from '../../ui/format';
import { colors, space, themed } from '../../ui/theme';
import { showDialog } from '../../ui/Dialog';

export default function RouteDetail() {
  const s = useS();
  const { id } = useLocalSearchParams<{ id: string }>();
  const routeId = Number(id);
  const route = useMemo(() => getRoute(routeId), [routeId]);
  const prepared = useMemo(() => loadRoute(routeId), [routeId]);
  const elev = useMemo(() => (prepared ? elevationOf([prepared.points], 'map') : null), [prepared]);
  const [name, setName] = useState(route?.name ?? '');
  const [activeId, setActiveId] = useActiveRouteId();
  const [units] = useUnits();

  if (!route || !prepared) {
    return (
      <SafeAreaView style={s.root}>
        <View style={s.scroll}>
          <Body>This route no longer exists.</Body>
          <Button label="Back" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const active = activeId === route.id;
  const turns = prepared.turns.filter((t) => t.kind !== 'arrive').length;
  // Rough riding time: 18 km/h on the flat plus 1 minute per 10 m of climbing.
  const estMs = (route.lengthM / (18 / 3.6) + (elev?.summary.gainM ?? 0) * 6) * 1000;
  const ev = (m: number) => elevationValue(m, units);

  const onRide = () => {
    setActiveId(route.id);
    router.navigate('/');
  };

  const onMenu = () =>
    showDialog(route.name, undefined, [
      {
        text: 'Delete route',
        style: 'destructive',
        onPress: () => {
          deleteRoute(route.id);
          router.back();
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon="arrow-back" label="Back" onPress={() => router.back()} />
        <TextInput
          value={name}
          onChangeText={setName}
          onEndEditing={() => renameRoute(route.id, name)}
          style={s.name}
          accessibilityLabel="Route name"
          returnKeyType="done"
          maxLength={60}
        />
        <IconButton icon="more-vert" label="More options" onPress={onMenu} />
      </View>

      <ScrollView contentContainerStyle={s.scroll}>
        <RideMap segments={[]} route={prepared.points} mode="fit" style={s.map} />
        <View style={s.stats}>
          <Stat label="DISTANCE" value={distanceValue(route.lengthM, units)} unit={distanceUnit(units)} />
          <Stat label="CLIMB" value={elev ? ev(elev.summary.gainM) : '—'} unit={elev ? elevationUnit(units) : undefined} />
          <Stat label="TURNS" value={String(turns)} />
        </View>
        <View style={s.stats}>
          <Stat
            label="≈ TIME"
            value={estMs >= 3_600_000 ? duration(estMs).replace(/:\d\d$/, '') : String(Math.max(1, Math.round(estMs / 60_000)))}
            unit={estMs >= 3_600_000 ? 'h' : 'min'}
          />
          <Stat label="DESCENT" value={elev ? ev(elev.summary.lossM) : '—'} unit={elev ? elevationUnit(units) : undefined} />
          <Stat label="HIGHEST" value={elev ? ev(elev.summary.maxM) : '—'} unit={elev ? elevationUnit(units) : undefined} />
        </View>
        {elev ? <ElevationChart profile={elev.profile} units={units} color={colors.route} /> : null}
      </ScrollView>

      <View style={s.footer}>
        {active ? (
          <>
            <Button label="Ride now" icon="navigation" size="large" onPress={() => router.navigate('/')} />
            <Button label="Stop following" variant="secondary" icon="close" onPress={() => setActiveId(null)} />
          </>
        ) : (
          <Button label="Follow this route" icon="navigation" size="large" onPress={onRide} />
        )}
      </View>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingTop: space.s },
  name: { flex: 1, color: colors.text, fontSize: 20, fontWeight: '800', padding: 0 },
  scroll: { padding: space.l, gap: space.l },
  map: { height: 320 },
  stats: { flexDirection: 'row', gap: space.m },
  footer: { padding: space.l, gap: space.s },
})
);
