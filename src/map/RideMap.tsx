import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Images,
  Layer,
  NativeUserLocation,
} from "@maplibre/maplibre-react-native";
import { memo, useEffect, useMemo, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Icon, IconButton } from "../ui/components";
import { colors, radius, themed } from '../ui/theme';
import { useMapStyle } from "./mapStyle";
import { Map } from "./SafeMap";
import { endpointsGeoJSON, trackBounds, trackGeoJSON } from "./track";
import { t } from '../i18n';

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
  /** fit mode: the track split by gradient, each piece with its colour (drawn over the track). */
  gradeLines?: { color: string; points: Point[] }[];
  /** fit mode: part of the track to highlight (a selected climb). */
  highlight?: Point[] | null;
  /** fit mode: a dot at this spot (where the finger is on the elevation chart). */
  marker?: Point | null;
  /** fit mode: full-screen map with zoom and "show all" buttons. Re-fits the track when it changes. */
  full?: boolean;
  /** Room above and below the zoom buttons (status bar, bottom bar). */
  controlsInset?: { top: number; bottom: number };
};

const ROUTE_ARROW = require("../../assets/map/route-arrow.png");

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/**
 * Live map: frames per second while following the rider. The map redraws all the time to glide
 * between GPS points; a bike computer does not need that at full speed, and drawing is one of
 * the bigger battery costs after the screen itself.
 */
const LIVE_MAP_FPS = 15;
const LIVE_PUCK_FPS = 10;

/**
 * Map with the ride's track as a lime line.
 * Memoised: the ride screen re-renders every second, the map only when its data changes.
 */
export const RideMap = memo(function RideMap({
  segments,
  mode,
  route,
  style,
  fitPadding,
  creditBottom = 6,
  gradeLines,
  highlight,
  marker,
  full = false,
  controlsInset = { top: 0, bottom: 0 },
}: Props) {
  const camera = useRef<CameraRef>(null);
  const zoom = useRef(14);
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
  const grades = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: (gradeLines ?? [])
        .filter((g) => g.points.length >= 2)
        .map((g) => ({
          type: "Feature",
          properties: { color: g.color },
          geometry: { type: "LineString", coordinates: g.points.map((q) => [q.lon, q.lat]) },
        })),
    }),
    [gradeLines],
  );
  const highlightLine = useMemo(
    () => (highlight && highlight.length >= 2 ? trackGeoJSON([highlight]) : EMPTY),
    [highlight],
  );
  const markerPoint = useMemo<GeoJSON.FeatureCollection>(
    () =>
      marker
        ? {
            type: "FeatureCollection",
            features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [marker.lon, marker.lat] } }],
          }
        : EMPTY,
    [marker],
  );
  const bounds = useMemo(
    () =>
      mode === "fit"
        ? trackBounds(route ? [...segments, route] : segments)
        : null,
    [segments, route, mode],
  );

  const fitAll = (duration = 400) => {
    if (bounds) camera.current?.fitBounds(bounds, { padding: fitPadding, duration });
  };
  // Switching between the small map and the full map changes its size: fit the track again.
  useEffect(() => {
    if (mode !== "fit") return;
    const t = setTimeout(() => {
      if (bounds) camera.current?.fitBounds(bounds, { padding: fitPadding, duration: 300 });
    }, 120);
    return () => clearTimeout(t);
    // Only on a mode change; padding and bounds come along with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);
  const zoomBy = (d: number) => {
    zoom.current = Math.max(3, Math.min(19, zoom.current + d));
    camera.current?.zoomTo(zoom.current, { duration: 250 });
  };

  if (mode === "fit" && !bounds) {
    return (
      <View
        style={[s.root, s.empty, style]}
        accessible
        accessibilityLabel={t('No GPS track recorded')}
      >
        <Icon name="gps-off" size={28} color={colors.text2} />
        <Text style={s.emptyText}>{t('No GPS track')}</Text>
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
        preferredFramesPerSecond={mode === "live" ? LIVE_MAP_FPS : undefined}
        onRegionDidChange={(e) => {
          zoom.current = e.nativeEvent.zoom;
        }}
        accessibilityLabel={
          mode === "live" ? t('Map with your route so far') : t('Map of this ride')
        }
      >
        <Images images={{ "route-arrow": ROUTE_ARROW }} />
        {mode === "live" ? (
          <Camera trackUserLocation="default" zoom={16} />
        ) : (
          <Camera
            ref={camera}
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
              // Riding: a wide, see-through guide, so the recorded track shows on top of it.
              paint={
                mode === "live"
                  ? { "line-color": colors.route, "line-width": 12, "line-opacity": 0.35 }
                  : { "line-color": colors.route, "line-width": 6, "line-opacity": 0.85 }
              }
              layout={{ "line-cap": "round", "line-join": "round" }}
            />
            {/* Arrows along the route so it is clear which way to ride. */}
            <Layer
              id="route-arrows"
              type="symbol"
              layout={{
                "symbol-placement": "line",
                "symbol-spacing": 40,
                "icon-image": "route-arrow",
                "icon-size": 0.5,
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
                "icon-rotation-alignment": "map",
                "icon-keep-upright": false,
              }}
              paint={{ "icon-opacity": mode === "live" ? 0.6 : 1 }}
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
        {mode === "fit" && gradeLines ? (
          <GeoJSONSource id="grades" data={grades}>
            <Layer
              id="grades-line"
              type="line"
              paint={{ "line-color": ["get", "color"], "line-width": 5 }}
              layout={{ "line-cap": "round", "line-join": "round" }}
            />
          </GeoJSONSource>
        ) : null}
        {mode === "fit" ? (
          <GeoJSONSource id="highlight" data={highlightLine}>
            <Layer
              id="highlight-line"
              type="line"
              paint={{ "line-color": colors.text, "line-width": 12, "line-opacity": 0.35 }}
              layout={{ "line-cap": "round", "line-join": "round" }}
            />
          </GeoJSONSource>
        ) : null}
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
          <NativeUserLocation androidPreferredFramesPerSecond={LIVE_PUCK_FPS} />
        )}
        {mode === "fit" ? (
          <GeoJSONSource id="marker" data={markerPoint}>
            <Layer
              id="marker-dot"
              type="circle"
              paint={{
                "circle-radius": 8,
                "circle-color": colors.text,
                "circle-stroke-color": colors.bg,
                "circle-stroke-width": 3,
              }}
            />
          </GeoJSONSource>
        ) : null}
      </Map>
      {full ? (
        <View style={[s.controls, { top: controlsInset.top, bottom: controlsInset.bottom }]} pointerEvents="box-none">
          <View style={s.ctlGroup}>
            <IconButton icon="plus" label={t('Zoom in')} onPress={() => zoomBy(1)} />
            <View style={s.ctlLine} />
            <IconButton icon="minus" label={t('Zoom out')} onPress={() => zoomBy(-1)} />
          </View>
          <View style={s.ctlGroup}>
            <IconButton icon="fit-all" label={t('Show the whole track')} onPress={() => fitAll()} />
          </View>
        </View>
      ) : null}
      {/* OpenStreetMap licence requires a visible credit. */}
      <Text style={[s.credit, { bottom: creditBottom }]} pointerEvents="none">
        © OpenStreetMap
      </Text>
    </View>
  );
});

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
  controls: { position: "absolute", right: 12, justifyContent: "center", gap: 12 },
  ctlGroup: { backgroundColor: colors.surface + "F2", borderRadius: 24, overflow: "hidden" },
  ctlLine: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: 8 },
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
