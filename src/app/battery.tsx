import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isBatteryOptimized, batterySteps, openBatterySettings } from '../battery/battery';
import { getActiveRide } from '../db/rides';
import { startRide } from '../recording/rideService';
import { isXiaomi } from '../report/phone';
import { Body, Button, Card, Icon, Title } from '../ui/components';
import { colors, space, themed } from '../ui/theme';
import { showDialog } from '../ui/Dialog';
import { t } from '../i18n';

export default function BatteryScreen() {
  const s = useS();
  const [optimized, setOptimized] = useState<boolean | null>(null);
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromSettings = from === 'settings';

  // Re-check when the screen opens and whenever the user returns from Settings.
  useFocusEffect(
    useCallback(() => {
      const check = () => isBatteryOptimized().then(setOptimized);
      check();
      const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
      return () => sub.remove();
    }, [])
  );

  const start = async () => {
    try {
      if (!getActiveRide()) await startRide();
      router.replace('/ride');
    } catch (e) {
      showDialog(t('Could not start recording'), String(e));
    }
  };

  const fixed = optimized === false;

  return (
    <SafeAreaView style={s.root}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={[s.iconCircle, { backgroundColor: fixed ? colors.soft : colors.warning + '22' }]}>
          <Icon name={fixed ? 'battery-full' : 'battery-alert'} size={40} color={fixed ? colors.onSoft : colors.warning} />
        </View>
        <Title>{fixed ? t('All set') : t('Turn off battery saving')}</Title>
        {fixed ? (
          <Body>
            {isXiaomi()
              ? t('Also turn on Autostart for Mooterio in your phone settings, so a long ride is not cut off.')
              : t('Rides keep recording with the screen off.')}
          </Body>
        ) : (
          <>
            <Body>{t('Otherwise Android may stop your ride when the screen is off.')}</Body>
            <Card>
              {batterySteps().map((step, i) => (
                <View key={i} style={s.step}>
                  <Text style={s.stepNum}>{i + 1}</Text>
                  <Body style={{ flex: 1 }}>{step}</Body>
                </View>
              ))}
            </Card>
            <Button label={t('Open battery settings')} icon="open-in-new" variant="secondary" onPress={openBatterySettings} />
          </>
        )}
      </ScrollView>
      <View style={s.footer}>
        {fromSettings ? (
          <Button label={t('Done')} icon="check" size="large" onPress={() => router.back()} />
        ) : (
          <>
            <Button label={fixed ? t('Start ride') : t('Start anyway')} icon="play-arrow" size="large" onPress={start} />
            <Button label={t('Not now')} variant="secondary" onPress={() => router.back()} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.l, gap: space.l, paddingTop: space.xl },
  step: { flexDirection: 'row', gap: space.m },
  iconCircle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  stepNum: { color: colors.primary, fontSize: 17, fontWeight: '800', width: 18 },
  footer: { padding: space.l, gap: space.m },
})
);
