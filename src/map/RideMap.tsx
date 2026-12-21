import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  NativeUserLocation,
} from "@maplibre/maplibre-react-native";
import { useMemo } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Icon } from "../ui/components";
import { colors, radius, themed } from '../ui/theme';
import { useMapStyle } from "./MapPreview";
import { endpointsGeoJSON, trackBounds, trackGeoJSON } from "./track";

type Point = { lat: number; lon: number };

type Props = {
  /** Recorded points, one array per GPS segment. */
  segments: Point[][];
  /** live: follow the rider. fit: show the whole ride. */
  mode: "live" | "fit";
  /** A route to follow, drawn under the track. */
  route?: Point[];
  style?: StyleProp<ViewStyle>;
  /** fit mode: room around the track (e.g. under a header or sheet). */
  fitPadding?: { top: number; right: number; bottom: number; left: number };
  creditBottom?: number;
};

/** Map with the ride's track as a lime line. */
export function RideMap({ segments, mode, route, style, fitPadding, creditBottom = 6 }: Props) {
  const s = useS();
  const mapStyle = useMapStyle();
  const track = useMemo(() => trackGeoJSON(segments), [segments]);
  const routeLine = useMemo(() => trackGeoJSON(route ? [route] : []), [route]);
  // Start/end dots: of the ride, or of the route when nothing was recorded.
  const ends = useMemo(
    () =>
      endpointsGeoJSON(
        segments.some((p) => p.length) ? segments : route ? [route] : [],
      ),
    [segments, route],
  );
  const bounds = useMemo(
    () =>
      mode === "fit"
        ? trackBounds(route ? [...segments, route] : segments)
        : null,
    [segments, route, mode],
  );

  if (mode === "fit" && !bounds) {
    return (
      <View
        style={[s.root, s.empty, style]}
        accessible
        accessibilityLabel="No GPS track recorded"
      >
        <Icon name="gps-off" size={28} color={colors.text2} />
        <Text style={s.emptyText}>No GPS track</Text>
      </View>
    );
  }

  return (
    <View style={[s.root, style]}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        logo={false}
        attribution={false}
        touchRotate={false}
        touchPitch={false}
        accessibilityLabel={
          mode === "live" ? "Map with your route so far" : "Map of this ride"
        }
      >
        {mode === "live" ? (
          <Camera trackUserLocation="default" zoom={16} />
        ) : (
          <Camera
            initialViewState={{
              bounds: bounds!,
              padding: fitPadding ?? { top: 32, right: 32, bottom: 32, left: 32 },
            }}
          />
        )}
        {route ? (
          <GeoJSONSource id="route" data={routeLine}>
            <Layer
              id="route-line"
              type="line"
              paint={{
                "line-color": colors.route,
                "line-width": 6,
                "line-opacity": 0.85,
              }}
              layout={{ "line-cap": "round", "line-join": "round" }}
            />
          </GeoJSONSource>
        ) : null}
        <GeoJSONSource id="track" data={track}>
          <Layer
            id="track-casing"
            type="line"
            paint={{ "line-color": colors.bg, "line-width": 8 }}
            layout={{ "line-cap": "round", "line-join": "round" }}
          />
          <Layer
            id="track-line"
            type="line"
            paint={{ "line-color": colors.track, "line-width": 5 }}
            layout={{ "line-cap": "round", "line-join": "round" }}
          />
        </GeoJSONSource>
        {mode === "fit" ? (
          <GeoJSONSource id="ends" data={ends}>
            <Layer
              id="ends-dot"
              type="circle"
              paint={{
                "circle-radius": 7,
                "circle-color": [
                  "match",
                  ["get", "kind"],
                  "start",
                  colors.primary,
                  colors.error,
                ],
                "circle-stroke-color": colors.bg,
                "circle-stroke-width": 3,
              }}
            />
          </GeoJSONSource>
        ) : (
          <NativeUserLocation />
        )}
      </Map>
      {/* OpenStreetMap licence requires a visible credit. */}
      <Text style={[s.credit, { bottom: creditBottom }]} pointerEvents="none">
        © OpenStreetMap
      </Text>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: {
    borderRadius: radius.l,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  empty: { alignItems: "center", justifyContent: "center", gap: 6 },
  emptyText: { color: colors.text2, fontSize: 14, fontWeight: "600" },
  credit: {
    position: "absolute",
    right: 8,
    bottom: 6,
    color: colors.text2,
    fontSize: 10,
    backgroundColor: colors.surface + 'E6',
    paddingHorizontal: 4,
    borderRadius: 4,
  },
})
);
