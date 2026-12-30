import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../ui/components';
import { colors, space, themed } from '../ui/theme';
import { t } from '../i18n';

/** "Map" with an on/off switch, for the ride screen. The hint above it is for riders who have not used it yet. */
export function MapSwitch({ on, onChange, hint, onHintClose }: { on: boolean; onChange: (on: boolean) => void; hint?: boolean; onHintClose?: () => void }) {
  const s = useS();
  return (
    <View style={s.wrap} pointerEvents="box-none">
      {hint ? (
        <Pressable accessibilityRole="button" accessibilityHint={t('Closes this tip')} onPress={onHintClose} style={s.hint}>
          <Icon name="battery-std" size={18} color={colors.onFill} />
          <Text style={s.hintText}>{t('Map off saves battery')}</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t('Map')}
        accessibilityHint={t('Turning the map off saves battery')}
        accessibilityState={{ checked: on }}
        onPress={() => onChange(!on)}
        hitSlop={8}
        style={({ pressed }) => [s.pill, pressed && { opacity: 0.6 }]}
      >
        <Text style={s.label}>{t('Map')}</Text>
        <View style={[s.rail, on && s.railOn]}>
          <View style={[s.knob, on && s.knobOn]} />
        </View>
      </Pressable>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    wrap: { alignItems: 'flex-start', gap: space.s },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.s,
      minHeight: 42,
      backgroundColor: colors.surface + 'F2',
      borderRadius: 21,
      paddingHorizontal: space.m,
      borderWidth: 1,
      borderColor: colors.border,
    },
    label: { color: colors.text, fontSize: 15, fontWeight: '700' },
    rail: { width: 40, height: 24, borderRadius: 12, padding: 3, backgroundColor: colors.text2 },
    railOn: { backgroundColor: colors.fill },
    knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.bg },
    knobOn: { alignSelf: 'flex-end', backgroundColor: colors.onFill },
    hint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.fill,
      borderRadius: 14,
      paddingHorizontal: space.m,
      paddingVertical: space.s,
    },
    hintText: { color: colors.onFill, fontSize: 14, fontWeight: '700' },
  })
);
