import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { Units } from '../domain/types';
import { setGoalM } from '../settings/store';
import { Icon } from './components';
import { showDialog } from './Dialog';
import { distanceUnit, distanceValue } from './format';
import { colors, radius, space, themed } from './theme';
import { t } from '../i18n';

const KM = 1000;
const MI = 1609.344;

/** Asks for a weekly distance goal; calls onDone with the new value (metres or null). */
export function pickGoal(units: Units, onDone: (m: number | null) => void) {
  const metric = units === 'metric';
  const opts = metric ? [25, 50, 75, 100, 150] : [15, 30, 50, 75, 100];
  showDialog(t('Weekly goal'), t('Distance to ride each week (Monday to Sunday).'), [
    ...opts.map((v) => ({
      text: `${v} ${metric ? 'km' : 'mi'}`,
      onPress: () => {
        const m = v * (metric ? KM : MI);
        setGoalM(m);
        onDone(m);
      },
    })),
    {
      text: t('No goal'),
      onPress: () => {
        setGoalM(null);
        onDone(null);
      },
    },
    { text: t('Cancel'), style: 'cancel' },
  ]);
}

type Props = {
  goal: { doneM: number; goalM: number; ratio: number } | null;
  streak: number;
  units: Units;
  onChange: (m: number | null) => void;
};

/** Progress ring towards the weekly goal, plus the week streak. */
export function GoalCard({ goal, streak, units, onChange }: Props) {
  const s = useS();
  const size = 76;
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = goal ? Math.min(1, goal.ratio) : 0;
  const done = goal !== null && goal.ratio >= 1;
  const unit = distanceUnit(units);
  const streakText = streak > 0 ? t(streak === 1 ? '{n} week in a row' : '{n} weeks in a row', { n: streak }) : t('Ride this week to start a streak');

  return (
    <Pressable
      style={s.card}
      onPress={() => pickGoal(units, onChange)}
      accessibilityRole="button"
      accessibilityLabel={
        goal
          ? t('Weekly goal: {done} of {goal}. {streak}. Change goal', {
              done: distanceValue(goal.doneM, units),
              goal: `${distanceValue(goal.goalM, units)} ${unit}`,
              streak: streakText,
            })
          : t('Set a weekly goal. {streak}', { streak: streakText })
      }
    >
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
          {goal ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={colors.primary}
              strokeWidth={stroke}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${c * ratio} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ) : null}
        </Svg>
        <View style={s.ringCenter}>
          {done ? (
            <Icon name="check" size={30} color={colors.primary} />
          ) : (
            <Text style={s.pct}>{goal ? `${Math.floor(goal.ratio * 100)}%` : '—'}</Text>
          )}
        </View>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {goal ? (
          <>
            <Text style={s.main}>
              {distanceValue(goal.doneM, units)} / {distanceValue(goal.goalM, units)} {unit}
            </Text>
            <Text style={s.sub}>{done ? t('Weekly goal reached!') : t('{distance} to go this week', { distance: `${distanceValue(goal.goalM - goal.doneM, units)} ${unit}` })}</Text>
          </>
        ) : (
          <>
            <Text style={s.main}>{t('Set a weekly goal')}</Text>
            <Text style={s.sub}>{t('Give each ride a purpose')}</Text>
          </>
        )}
        <View style={s.streak}>
          <Icon name="local-fire-department" size={18} color={streak > 0 ? colors.warning : colors.text2} />
          <Text style={s.sub}>{streakText}</Text>
        </View>
      </View>
      <Icon name="chevron-right" color={colors.text2} />
    </Pressable>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.m,
      padding: space.m,
      borderRadius: radius.l,
      backgroundColor: colors.surface,
    },
    ringCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
    pct: { color: colors.text, fontSize: 17, fontWeight: '900' },
    main: { color: colors.text, fontSize: 20, fontWeight: '800' },
    sub: { color: colors.text2, fontSize: 14 },
    streak: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  })
);
