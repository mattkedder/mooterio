import { Map as NativeMap, type MapProps } from '@maplibre/maplibre-react-native';
import { useLayoutEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../ui/components';
import { colors, themed } from '../ui/theme';
import { clearMapMark, markMap, useMapOn } from './mapGuard';
import { t } from '../i18n';

/** A map that has run this long without trouble has loaded. */
const SETTLED_MS = 10_000;
let open = 0;

/**
 * MapLibre's map, except that it can be off (after it crashed the app, or by choice in Settings).
 * Use this one everywhere instead of the library's.
 */
export function Map(props: MapProps) {
  const s = useS();
  const on = useMapOn();

  // Before the native map gets to work, so even a crash right away leaves its mark.
  useLayoutEffect(() => {
    if (!on) return;
    open++;
    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      clearTimeout(timer);
      const at = Date.now();
      markMap({ at, settled: false });
      timer = setTimeout(() => markMap({ at, settled: true }), SETTLED_MS);
    };
    const stop = () => {
      clearTimeout(timer);
      clearMapMark();
    };
    if (AppState.currentState !== 'background') start();
    // In the background the app may be closed for many reasons that have nothing to do with the map.
    const sub = AppState.addEventListener('change', (st) => (st === 'active' ? start() : st === 'background' && stop()));
    return () => {
      sub.remove();
      clearTimeout(timer);
      if (--open === 0) clearMapMark();
      else markMap({ at: Date.now(), settled: true }); // another map is still open underneath
    };
  }, [on]);

  if (on) return <NativeMap {...props} />;
  return (
    <View style={[props.style, s.off]} accessible accessibilityLabel={t('Map is off. Turn it on in Settings')}>
      <Icon name="map-pin" size={26} color={colors.text2} />
      <Text style={s.text}>{t('Map is off · Settings')}</Text>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    off: { alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.surface },
    text: { color: colors.text2, fontSize: 14, fontWeight: '600' },
  })
);
