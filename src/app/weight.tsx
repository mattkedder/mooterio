import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BodyFields, fieldOk, parseHeight, parseWeight } from '../plan/BodyFields';
import { getHeightCm, getWeightKg, saveHeightCm, saveWeightKg } from '../settings/store';
import { Body, Button, IconButton, Title } from '../ui/components';
import { colors, space, themed } from '../ui/theme';
import { t } from '../i18n';

/** Height and weight. Both optional; an emptied box removes that number. */
export default function Weight() {
  const s = useS();
  const [height, setHeight] = useState(() => String(getHeightCm() ?? ''));
  const [weight, setWeight] = useState(() => String(getWeightKg() ?? ''));
  const h = parseHeight(height);
  const w = parseWeight(weight);
  const valid = fieldOk(height, h) && fieldOk(weight, w);

  const save = () => {
    if (!valid) return;
    saveHeightCm(h);
    saveWeightKg(w);
    router.back();
  };

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon="close" label={t('Close')} onPress={() => router.back()} />
      </View>
      <View style={s.body}>
        <Title>{t('Your body')}</Title>
        <Body>{t('Used to estimate calories and your body mass index. Stays on this phone.')}</Body>
        <BodyFields height={height} weight={weight} onHeight={setHeight} onWeight={setWeight} onSubmit={save} />
        <Button label={t('Save')} icon="check" size="large" onPress={save} disabled={!valid} />
      </View>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    top: { flexDirection: 'row', padding: space.xs },
    body: { padding: space.l, gap: space.l },
  })
);
