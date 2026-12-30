import {
  Camera,
  GeoJSONSource,
  Layer,
  NativeUserLocation,
} from "@maplibre/maplibre-react-native";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useMapStyle } from "../../map/mapStyle";
import { Map } from "../../map/SafeMap";
import { trackGeoJSON } from "../../map/track";
import { planRoute, type BikeProfile } from "../../route/brouter";
import type { LatLon } from "../../route/route";
import { saveRoute } from "../../route/routes";
import { useUnits } from "../../settings/store";
import { Button, Icon, IconButton } from "../../ui/components";
import { distanceUnit, distanceValue } from "../../ui/format";
import { colors, space, themed } from "../../ui/theme";
import { showDialog } from "../../ui/Dialog";
import { dateLocale, t, type TextKey } from '../../i18n';

const PROFILES: {
  id: BikeProfile;
  icon: "speed" | "directions-bike";
  label: TextKey;
}[] = [
  { id: "fastbike", icon: "speed", label: "Road" },
  { id: "trekking", icon: "directions-bike", label: "Mixed" },
];

export default function PlanRoute() {
  const s = useS();
  const insets = useSafeAreaInsets();
  const dock = { paddingBottom: insets.bottom + space.l };
  const mapStyle = useMapStyle();
  const [units] = useUnits();
  const [dest, setDest] = useState<LatLon | null>(null);
  const [profile, setProfile] = useState<BikeProfile>("fastbike");
  const [route, setRoute] = useState<{
    points: LatLon[];
    lengthM: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const line = useMemo(
    () => trackGeoJSON(route ? [route.points] : []),
    [route],
  );
  const destPoint = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: dest
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "Point", coordinates: [dest.lon, dest.lat] },
            },
          ]
        : [],
    }),
    [dest],
  );

  const plan = async (to: LatLon, p: BikeProfile) => {
    setBusy(true);
    setRoute(null);
    try {
      const here =
        (await Location.getLastKnownPositionAsync({
          maxAge: 60_000,
          requiredAccuracy: 100,
        })) ??
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }));
      setRoute(
        await planRoute(
          { lat: here.coords.latitude, lon: here.coords.longitude },
          to,
          p,
        ),
      );
    } catch (e) {
      showDialog(
        t('Could not plan route'),
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      setBusy(false);
    }
  };

  const onLongPress = (lngLat: [number, number]) => {
    const to = { lat: lngLat[1], lon: lngLat[0] };
    setDest(to);
    plan(to, profile);
  };

  const onProfile = (p: BikeProfile) => {
    setProfile(p);
    if (dest) plan(dest, p);
  };

  const onSave = () => {
    if (!route) return;
    const id = saveRoute(
      t('Route {date}', { date: new Date().toLocaleDateString(dateLocale()) }),
      "planned",
      route.points,
    );
    router.replace(`/route/${id}`);
  };

  return (
    <View style={s.root}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        logo={false}
        attribution={false}
        touchRotate={false}
        touchPitch={false}
        onLongPress={(e) => onLongPress(e.nativeEvent.lngLat)}
        accessibilityLabel={t('Map. Press and hold to choose a destination')}
      >
        <Camera trackUserLocation={dest ? undefined : "default"} zoom={14} />
        <NativeUserLocation />
        <GeoJSONSource id="plan-route" data={line}>
          <Layer
            id="plan-route-casing"
            type="line"
            paint={{ "line-color": colors.bg, "line-width": 9 }}
            layout={{ "line-cap": "round", "line-join": "round" }}
          />
          <Layer
            id="plan-route-line"
            type="line"
            paint={{ "line-color": colors.route, "line-width": 6 }}
            layout={{ "line-cap": "round", "line-join": "round" }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="plan-dest" data={destPoint}>
          <Layer
            id="plan-dest-dot"
            type="circle"
            paint={{
              "circle-radius": 9,
              "circle-color": colors.error,
              "circle-stroke-color": colors.bg,
              "circle-stroke-width": 3,
            }}
          />
        </GeoJSONSource>
      </Map>
      <SafeAreaView style={s.overlay} edges={["top", "left", "right"]} pointerEvents="box-none">
        <View style={s.top}>
          <View style={s.round}>
            <IconButton
              icon="arrow-back"
              label={t('Back')}
              onPress={() => router.back()}
            />
          </View>
          <View style={s.chips}>
            {PROFILES.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityState={{ selected: profile === p.id }}
                accessibilityLabel={t('{kind} bike routing', { kind: t(p.label) })}
                onPress={() => onProfile(p.id)}
                style={[s.chip, profile === p.id && s.chipOn]}
              >
                <Icon
                  name={p.icon}
                  size={18}
                  color={profile === p.id ? colors.onFill : colors.text}
                />
                <Text
                  style={[
                    s.chipText,
                    profile === p.id && { color: colors.onFill },
                  ]}
                >
                  {t(p.label)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={s.bottom} pointerEvents="box-none">
          <Text style={s.credit} pointerEvents="none">
            © OpenStreetMap · BRouter
          </Text>
          {busy ? (
            <View style={[s.card, dock]}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : route ? (
            <View style={[s.card, dock]}>
              <View style={s.distanceRow}>
                <Icon name="route" color={colors.route} />
                <Text style={s.distance}>
                  {distanceValue(route.lengthM, units)} {distanceUnit(units)}
                </Text>
              </View>
              <Button
                label={t('Save route')}
                icon="check"
                size="large"
                onPress={onSave}
              />
            </View>
          ) : (
            <View style={[s.card, s.hint, dock]}>
              <Icon name="map-pin" color={colors.primary} />
              <Text style={s.hintText}>{t('Hold the map to set a destination')}</Text>
            </View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  overlay: { ...StyleSheet.absoluteFill, justifyContent: "space-between" },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: space.m,
  },
  round: { backgroundColor: colors.surface + "EE", borderRadius: 999 },
  chips: {
    flexDirection: "row",
    backgroundColor: colors.surface + "EE",
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: space.m,
    paddingVertical: 8,
    borderRadius: 999,
  },
  chipOn: { backgroundColor: colors.fill },
  chipText: { color: colors.text, fontWeight: "700", fontSize: 15 },
  bottom: {},
  // Docked sheet, edge to edge at the bottom (its padding keeps clear of the navigation bar).
  card: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.l,
    gap: space.m,
  },
  hint: { flexDirection: "row", alignItems: "center" },
  hintText: { color: colors.text, fontSize: 16, fontWeight: "600", flex: 1 },
  distanceRow: { flexDirection: "row", alignItems: "center", gap: space.s },
  distance: { color: colors.text, fontSize: 28, fontWeight: "900" },
  credit: {
    alignSelf: "flex-end",
    marginBottom: space.s,
    marginRight: space.s,
    color: colors.text2,
    fontSize: 10,
    backgroundColor: colors.surface + 'E6',
    paddingHorizontal: 4,
    borderRadius: 4,
  },
})
);
