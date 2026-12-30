import { Camera, GeoJSONSource, Layer, NativeUserLocation } from '@maplibre/maplibre-react-native';
import { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { TILE_DEG, type MaxSquare } from '../explore/engine';
import { rectPolygon, squaresBounds, squaresGeoJSON } from './squares';
import { Icon } from '../ui/components';
import { colors, radius, themed } from '../ui/theme';
import { useMapStyle } from './mapStyle';
import { Map } from './SafeMap';
import { t } from '../i18n';

type Props = {
  tiles: string[];
  square: MaxSquare;
  /** preview: small and still. full: pan and zoom, with your position. */
  mode: 'preview' | 'full';
  style?: StyleProp<ViewStyle>;
  /** Edge to edge: no rounded corners or border. */
  edge?: boolean;
  /** Extra room around the squares when fitting the view (e.g. under a header or sheet). */
  padding?: { top: number; right: number; bottom: number; left: number };
  creditBottom?: number;
};

/** Map of every explored square, with the max square outlined. */
export function ExploreMap({ tiles, square, mode, style, edge, padding, creditBottom = 6 }: Props) {
  const s = useS();
  const mapStyle = useMapStyle();
  const squares = useMemo(() => squaresGeoJSON(tiles), [tiles]);
  const bounds = useMemo(() => squaresBounds(tiles), [tiles]);
  const box = useMemo(
    () =>
      ({
        type: 'FeatureCollection',
        features: square.size
          ? [
              rectPolygon([
                square.x * TILE_DEG,
                square.y * TILE_DEG,
                (square.x + square.size) * TILE_DEG,
                (square.y + square.size) * TILE_DEG,
              ]),
            ]
          : [],
      }) as GeoJSON.FeatureCollection<GeoJSON.Polygon>,
    [square]
  );
  const still = mode === 'preview';

  if (!bounds && still) {
    return (
      <View style={[s.root, edge && s.edge, s.empty, style]} accessible accessibilityLabel={t('No explored squares yet')}>
        <Icon name="grid" size={28} color={colors.text2} />
        <Text style={s.emptyText}>{t('Ride to uncover the map')}</Text>
      </View>
    );
  }

  return (
    <View style={[s.root, edge && s.edge, style]} pointerEvents={still ? 'none' : 'auto'}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        logo={false}
        attribution={false}
        touchRotate={false}
        touchPitch={false}
        dragPan={!still}
        touchZoom={!still}
        accessibilityLabel={t('Map of {n} explored squares', { n: tiles.length })}
      >
        {bounds ? (
          <Camera initialViewState={{ bounds, padding: padding ?? { top: 24, right: 24, bottom: 24, left: 24 } }} />
        ) : (
          <Camera trackUserLocation="default" zoom={12} />
        )}
        <GeoJSONSource id="squares" data={squares}>
          <Layer id="squares-fill" type="fill" paint={{ 'fill-color': colors.fill, 'fill-opacity': 0.4, 'fill-antialias': false }} />
        </GeoJSONSource>
        <GeoJSONSource id="max-square" data={box}>
          <Layer id="max-square-line" type="line" paint={{ 'line-color': colors.primary, 'line-width': 3 }} />
        </GeoJSONSource>
        {still ? null : <NativeUserLocation />}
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
    root: { borderRadius: radius.l, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    edge: { borderRadius: 0, borderWidth: 0 },
    empty: { alignItems: 'center', justifyContent: 'center', gap: 6 },
    emptyText: { color: colors.text2, fontSize: 14, fontWeight: '600' },
    credit: {
      position: 'absolute',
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
