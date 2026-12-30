import { Camera, GeoJSONSource, Layer, NativeUserLocation } from '@maplibre/maplibre-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, themed } from '../ui/theme';
import { useMapStyle } from './mapStyle';
import { Map } from './SafeMap';
import { t } from '../i18n';

/** Small map following the rider's position. Needs location permission. */
export function MapPreview({
  height = 200,
  edge = false,
  creditBottom = 6,
  fixedCenter,
}: {
  height?: number;
  edge?: boolean;
  creditBottom?: number;
  /** Demo screenshots: a fixed [lon, lat] with a position dot, instead of following GPS. */
  fixedCenter?: [number, number];
}) {
  const s = useS();
  const mapStyle = useMapStyle();
  return (
    <View style={[s.root, edge && s.edge, { height }]}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        logo={false}
        attribution={false}
        touchRotate={false}
        touchPitch={false}
        // A small preview: no need to draw it at full speed (see RideMap).
        preferredFramesPerSecond={15}
        accessibilityLabel={t('Map of your current location')}
      >
        {fixedCenter ? (
          <>
            <Camera center={fixedCenter} zoom={14.5} />
            <GeoJSONSource id="here" data={{ type: 'Point', coordinates: fixedCenter }}>
              <Layer id="here-halo" type="circle" paint={{ 'circle-radius': 22, 'circle-color': '#2F80ED', 'circle-opacity': 0.18 }} />
              <Layer
                id="here-dot"
                type="circle"
                paint={{ 'circle-radius': 8, 'circle-color': '#2F80ED', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 }}
              />
            </GeoJSONSource>
          </>
        ) : (
          <>
            <Camera trackUserLocation="default" zoom={15} />
            <NativeUserLocation androidPreferredFramesPerSecond={10} />
          </>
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
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  edge: { borderRadius: 0, borderWidth: 0 },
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
