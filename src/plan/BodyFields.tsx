import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, space, themed } from '../ui/theme';
import { bmi, bmiLabel, HEIGHT_MAX, HEIGHT_MIN } from './body';
import { t } from '../i18n';

/** A typed number, or null when empty or out of range. */
export function parseNumber(text: string, min: number, max: number): number | null {
  const v = Number(text.replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 10) / 10 : null;
}
export const parseHeight = (text: string) => parseNumber(text, HEIGHT_MIN, HEIGHT_MAX);
export const parseWeight = (text: string) => parseNumber(text, 20, 300);
/** Empty is fine (the rider may skip it); something typed has to make sense. */
export const fieldOk = (text: string, value: number | null) => text.trim() === '' || value !== null;

/** Height and weight boxes, with the body mass index shown as soon as both are filled in. */
export function BodyFields({
  height,
  weight,
  onHeight,
  onWeight,
  onSubmit,
}: {
  height: string;
  weight: string;
  onHeight: (t: string) => void;
  onWeight: (t: string) => void;
  onSubmit?: () => void;
}) {
  const s = useS();
  const h = parseHeight(height);
  const w = parseWeight(weight);
  const index = bmi(w, h);
  return (
    <View style={s.root}>
      <View style={s.row}>
        <Field label={t('Height')} unit="cm" value={height} onChange={onHeight} placeholder="170" bad={!fieldOk(height, h)} a11y={t('Height in centimetres')} />
        <Field
          label={t('Weight')}
          unit="kg"
          value={weight}
          onChange={onWeight}
          placeholder="70"
          bad={!fieldOk(weight, w)}
          a11y={t('Body weight in kilograms')}
          onSubmit={onSubmit}
        />
      </View>
      <View style={s.result} accessibilityLiveRegion="polite">
        {index !== null ? (
          <>
            <Text style={s.resultValue}>{index.toFixed(1)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.resultLabel}>{t('Body mass index (BMI / IMT)')}</Text>
              <Text style={s.resultText}>{bmiLabel(index)}</Text>
            </View>
          </>
        ) : (
          <Text style={s.hint}>{t('Fill in both to see your body mass index (BMI / IMT).')}</Text>
        )}
      </View>
    </View>
  );
}

function Field(p: {
  label: string;
  unit: string;
  value: string;
  onChange: (t: string) => void;
  placeholder: string;
  bad: boolean;
  a11y: string;
  onSubmit?: () => void;
}) {
  const s = useS();
  return (
    <View style={s.field}>
      <Text style={s.label}>{p.label}</Text>
      <View style={[s.inputRow, p.bad && s.inputBad]}>
        <TextInput
          value={p.value}
          onChangeText={p.onChange}
          keyboardType="decimal-pad"
          maxLength={5}
          placeholder={p.placeholder}
          placeholderTextColor={colors.text2 + '59'}
          style={s.input}
          accessibilityLabel={p.a11y}
          onSubmitEditing={p.onSubmit}
        />
        <Text style={s.unit}>{p.unit}</Text>
      </View>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { gap: space.m },
    row: { flexDirection: 'row', gap: space.m },
    field: { flex: 1, gap: space.xs },
    label: { color: colors.text2, fontSize: 14, fontWeight: '700' },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      paddingHorizontal: space.m,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    inputBad: { borderColor: colors.error },
    input: { flex: 1, color: colors.text, fontSize: 30, fontWeight: '800', paddingVertical: space.m },
    unit: { color: colors.text2, fontSize: 18, fontWeight: '700' },
    result: {
      minHeight: 72,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.m,
      padding: space.m,
      borderRadius: radius.l,
      backgroundColor: colors.surface,
    },
    resultValue: { color: colors.primary, fontSize: 32, fontWeight: '900', fontVariant: ['tabular-nums'] },
    resultLabel: { color: colors.text2, fontSize: 13 },
    resultText: { color: colors.text, fontSize: 17, fontWeight: '800' },
    hint: { flex: 1, color: colors.text2, fontSize: 15 },
  })
);
