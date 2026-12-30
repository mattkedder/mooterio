import { StyleSheet, Text, View } from 'react-native';
import type { Units } from '../domain/types';
import { Icon, type IconName } from '../ui/components';
import { shortDistance } from '../ui/format';
import { colors, radius, space, themed } from '../ui/theme';
import { TURN_LABEL, type NavState, type TurnKind } from './route';
import { t, tr } from '../i18n';

const TURN_ICON: Record<TurnKind, IconName> = {
  'slight-left': 'arrow-up-left',
  left: 'corner-up-left',
  'sharp-left': 'corner-up-left',
  'slight-right': 'arrow-up-right',
  right: 'corner-up-right',
  'sharp-right': 'corner-up-right',
  'u-turn': 'undo-2',
  arrive: 'flag',
};

/** Distance at which the rider is considered to have arrived, m. */
export const ARRIVED_M = 30;

/** Next instruction while following a route: "↱ 250 m · Turn right", or an off-route warning. */
export function NavBanner({ nav, off, units }: { nav: NavState | null; off: boolean; units: Units }) {
  const s = useS();
  if (!nav) {
    return (
      <View style={[s.root, s.waiting]} accessible accessibilityLabel={t('Waiting for GPS to follow the route')}>
        <Icon name="navigation" size={36} color={colors.text2} />
        <Text style={s.label}>{t('Finding route…')}</Text>
      </View>
    );
  }
  if (off) {
    return (
      <View style={[s.root, s.off]} accessible accessibilityLiveRegion="assertive" accessibilityLabel={t('Off route by {distance}', { distance: shortDistance(nav.offM, units) })}>
        <Icon name="triangle-alert" size={44} color={colors.onPrimary} />
        <View style={s.textCol}>
          <Text style={[s.distance, s.dark]}>{shortDistance(nav.offM, units)}</Text>
          <Text style={[s.label, s.dark]}>{t('Off route')}</Text>
        </View>
      </View>
    );
  }
  const arrived = nav.next?.kind === 'arrive' && nav.toNextM <= ARRIVED_M;
  const kind = nav.next?.kind ?? 'arrive';
  const label = arrived ? t('Arrived') : tr(TURN_LABEL[kind]);
  const dist = shortDistance(nav.toNextM, units);
  return (
    <View style={s.root} accessible accessibilityLiveRegion="polite" accessibilityLabel={arrived ? t('Arrived') : t('{turn} in {distance}', { turn: label, distance: dist })}>
      <View style={s.iconBox}>
        <Icon name={arrived ? 'flag' : TURN_ICON[kind]} size={44} color={colors.onPrimary} />
      </View>
      <View style={s.textCol}>
        {arrived ? null : <Text style={s.distance}>{dist}</Text>}
        <Text style={s.label}>{label}</Text>
      </View>
      <Text style={s.remaining}>{shortDistance(nav.remainingM, units)}</Text>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.m,
    marginTop: space.s,
  },
  waiting: { opacity: 0.8 },
  off: { backgroundColor: colors.error, borderColor: colors.error },
  iconBox: { backgroundColor: colors.primary, borderRadius: radius.m, padding: 6 },
  textCol: { flex: 1 },
  distance: { color: colors.text, fontSize: 32, fontWeight: '900', fontVariant: ['tabular-nums'] },
  label: { color: colors.text2, fontSize: 16, fontWeight: '700' },
  dark: { color: colors.onPrimary },
  remaining: { color: colors.text2, fontSize: 14, fontWeight: '700', alignSelf: 'flex-start' },
})
);
