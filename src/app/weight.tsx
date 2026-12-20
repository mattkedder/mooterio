import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWeightKg } from '../settings/store';
import { Body, Button, IconButton, Title } from '../ui/components';
import { colors, radius, space, themed } from '../ui/theme';

export default function Weight() {
  const s = useS();
  const [kg, setKg] = useWeightKg();
  const [text, setText] = useState(kg !== null ? String(kg) : '');
  const value = Number(text.replace(',', '.'));
  const valid = text.trim() !== '' && Number.isFinite(value) && value >= 20 && value <= 300;

  const save = () => {
    if (!valid) return;
    setKg(Math.round(value * 10) / 10);
    router.back();
  };

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon="close" label="Close" onPress={() => router.back()} />
      </View>
      <View style={s.body}>
        <Title>Body weight</Title>
        <Body>Only used to estimate calories. Stays on this phone.</Body>
        <View style={s.inputRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            autoFocus
            maxLength={5}
            placeholder="70"
            placeholderTextColor={colors.text2}
            style={s.input}
            accessibilityLabel="Body weight in kilograms"
            onSubmitEditing={save}
          />
          <Text style={s.unit}>kg</Text>
        </View>
        <Button label="Save" icon="check" size="large" onPress={save} disabled={!valid} />
        {kg !== null ? (
          <Button
            label="Remove"
            variant="secondary"
            onPress={() => {
              setKg(null);
              router.back();
            }}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', padding: space.xs },
  body: { padding: space.l, gap: space.l },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.l,
  },
  input: { flex: 1, color: colors.text, fontSize: 40, fontWeight: '800', paddingVertical: space.m },
  unit: { color: colors.text2, fontSize: 22, fontWeight: '700' },
})
);
