import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Animated, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RideMap } from '../../map/RideMap';
import { elevationOf } from '../../metrics/elevation';
import { deleteRoute, getRoute, loadRoute, renameRoute, useActiveRouteId } from '../../route/routes';
import { useUnits } from '../../settings/store';
import { Body, Button, IconButton, Stat } from '../../ui/components';
import { ElevationChart } from '../../ui/ElevationChart';
import { distanceUnit, distanceValue, duration, elevationUnit, elevationValue } from '../../ui/format';
import { colors, space, themed } from '../../ui/theme';
import { showDialog } from '../../ui/Dialog';

/** How far the sheet overlaps the bottom of the map. */
const OVERLAP = 24;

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
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const mapH = Math.round(winH * 0.48);
  const [scrollY] = useState(() => new Animated.Value(0));
  const scrimOpacity = scrollY.interpolate({
    inputRange: [0, Math.max(1, mapH - OVERLAP - insets.top)],
    outputRange: [0.6, 1],
    extrapolate: 'clamp',
  });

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
    <View style={s.root}>
      {/* The route, edge to edge under the status bar. */}
      <RideMap
        segments={[]}
        route={prepared.points}
        mode="fit"
        style={[s.map, { height: mapH }]}
        fitPadding={{ top: insets.top + 72, right: 32, bottom: OVERLAP + 32, left: 32 }}
        creditBottom={OVERLAP + 6}
      />

      <Animated.ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{ paddingTop: mapH - OVERLAP }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        <View style={[s.mapArea, { height: mapH - OVERLAP }]} pointerEvents="box-none">
          <View style={[s.top, { top: insets.top + space.s }]}>
            <View style={s.round}>
              <IconButton icon="arrow-back" label="Back" onPress={() => router.back()} />
            </View>
            <View style={s.round}>
              <IconButton icon="more-vert" label="More options" onPress={onMenu} />
            </View>
          </View>
        </View>

        <View style={[s.sheet, { minHeight: winH - mapH + OVERLAP }]}>
          <View style={s.grabber} />
          <TextInput
            value={name}
            onChangeText={setName}
            onEndEditing={() => renameRoute(route.id, name)}
            style={s.name}
            accessibilityLabel="Route name"
            returnKeyType="done"
            maxLength={60}
          />
          <View style={s.stats}>
            <Stat label="Distance" value={distanceValue(route.lengthM, units)} unit={distanceUnit(units)} />
            <Stat label="Climb" value={elev ? ev(elev.summary.gainM) : '—'} unit={elev ? elevationUnit(units) : undefined} />
            <Stat label="Turns" value={String(turns)} />
          </View>
          <View style={s.stats}>
            <Stat
              label="About"
              value={estMs >= 3_600_000 ? duration(estMs).replace(/:\d\d$/, '') : String(Math.max(1, Math.round(estMs / 60_000)))}
              unit={estMs >= 3_600_000 ? 'h' : 'min'}
            />
            <Stat label="Descent" value={elev ? ev(elev.summary.lossM) : '—'} unit={elev ? elevationUnit(units) : undefined} />
            <Stat label="Highest" value={elev ? ev(elev.summary.maxM) : '—'} unit={elev ? elevationUnit(units) : undefined} />
          </View>
          {elev ? <ElevationChart profile={elev.profile} units={units} color={colors.route} /> : null}
        </View>
      </Animated.ScrollView>

      <Animated.View style={[s.scrim, { height: insets.top, opacity: scrimOpacity }]} pointerEvents="none" />

      <View style={[s.footer, { paddingBottom: insets.bottom + space.m }]}>
        {active ? (
          <>
            <Button label="Ride now" icon="navigation" size="large" onPress={() => router.navigate('/')} />
            <Button label="Stop following" variant="secondary" icon="close" onPress={() => setActiveId(null)} />
          </>
        ) : (
          <Button label="Follow this route" icon="navigation" size="large" onPress={onRide} />
        )}
      </View>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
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
      paddingBottom: 180,
      gap: space.l,
    },
    grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: space.s },
    name: { color: colors.text, fontSize: 24, fontWeight: '800', padding: 0 },
    stats: { flexDirection: 'row', gap: space.m },
    scrim: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.bg },
    footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, paddingTop: space.m, gap: space.s, backgroundColor: colors.bg },
  })
);
