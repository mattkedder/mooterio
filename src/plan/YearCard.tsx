import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Units } from '../domain/types';
import { Icon } from '../ui/components';
import { colors, radius, space, themed } from '../ui/theme';
import type { RiderScore } from './body';
import { wholeDistance, type Plan, type YearProgress } from './plan';
import { t, tr } from '../i18n';

/** The year's goal as a bar, with a mark where an even pace would be today. Tap to plan again. */
export function YearCard({
  plan,
  progress,
  units,
  rider,
}: {
  plan: Plan;
  progress: YearProgress;
  units: Units;
  rider: RiderScore;
}) {
  const s = useS();
  const done = progress.ratio >= 1;
  const gapM = progress.paceM - progress.doneM;
  const status =
    progress.startsInDays > 0
      ? t(progress.startsInDays === 1 ? 'Starts in {n} day' : 'Starts in {n} days', { n: progress.startsInDays })
      : done
        ? t('Goal reached!')
        : gapM > plan.weekM
          ? t('{distance} behind pace', { distance: wholeDistance(gapM, units) })
          : gapM < -plan.weekM
            ? t('{distance} ahead of pace', { distance: wholeDistance(-gapM, units) })
            : t('On pace');
  const pct = (v: number) => `${Math.min(100, Math.max(0, v * 100))}%` as const;

  return (
    <Pressable
      style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}
      onPress={() => router.push('/plan?from=home')}
      accessibilityRole="button"
      accessibilityLabel={t(
        '{year} goal: {done} of {goal}. {status}. {title}. Rider score {score}, {label}. Change plan',
        {
          year: plan.year,
          done: wholeDistance(progress.doneM, units),
          goal: wholeDistance(plan.yearM, units),
          status,
          title: tr(plan.title),
          score: rider.score,
          label: rider.label,
        }
      )}
    >
      <View style={s.head}>
        <Icon name="trophy" size={20} color={colors.primary} />
        <Text style={s.label}>
          {plan.year} · {tr(plan.title)}
        </Text>
        <Icon name="chevron-right" color={colors.text2} />
      </View>
      <Text style={s.main}>
        {wholeDistance(progress.doneM, units).replace(/ \w+$/, '')} / {wholeDistance(plan.yearM, units)}
      </Text>
      <View style={s.track}>
        <View style={[s.fill, { width: pct(progress.ratio) }]} />
        {progress.startsInDays === 0 && !done ? <View style={[s.pace, { left: pct(progress.paceM / plan.yearM) }]} /> : null}
      </View>
      <View style={s.foot}>
        <Text style={[s.sub, { flex: 1 }]}>{status}</Text>
        <Text style={s.sub}>
          {t('Rider score')} <Text style={s.score}>{rider.score}</Text> · {rider.label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Shown on Home until the rider has a goal: one tap opens the questions. */
export function SetGoalCard({ year }: { year: number }) {
  const s = useS();
  return (
    <Pressable
      style={({ pressed }) => [s.card, s.invite, pressed && { opacity: 0.7 }]}
      onPress={() => router.push('/plan?from=home')}
      accessibilityRole="button"
      accessibilityLabel={t('Set your {year} goal. 4 quick questions', { year })}
    >
      <Icon name="trophy" size={28} color={colors.primary} />
      <View style={{ flex: 1 }}>
        <Text style={s.inviteTitle}>{t('Set your {year} goal', { year })}</Text>
        <Text style={s.sub}>{t('4 quick questions · less than a minute')}</Text>
      </View>
      <Icon name="chevron-right" color={colors.text2} />
    </Pressable>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    card: { gap: space.s, padding: space.l, borderRadius: radius.l, backgroundColor: colors.surface },
    invite: { flexDirection: 'row', alignItems: 'center', gap: space.m, borderWidth: 1, borderColor: colors.primary },
    inviteTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.s },
    label: { flex: 1, color: colors.text2, fontSize: 14, fontWeight: '700' },
    main: { color: colors.text, fontSize: 24, fontWeight: '900', fontVariant: ['tabular-nums'] },
    track: { height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' },
    fill: { height: 10, borderRadius: 5, backgroundColor: colors.fill },
    pace: { position: 'absolute', top: 0, bottom: 0, width: 3, marginLeft: -1, backgroundColor: colors.text },
    foot: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m },
    score: { color: colors.text, fontWeight: '800' },
    sub: { color: colors.text2, fontSize: 14 },
  })
);
