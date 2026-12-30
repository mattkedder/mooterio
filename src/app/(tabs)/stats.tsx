import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listSavedRides, type Ride } from '../../db/rides';
import { dailyBars, thisAndLastWeek, totals, weeklyBars } from '../../metrics/stats';
import { getGoalM, getWeightKg, useUnits } from '../../settings/store';
import { consistency, counts, goalProgress, RECORD_LABEL, records, type RecordKind } from '../../metrics/progress';
import { rideNumbers } from '../../metrics/rideNumbers';
import { GoalCard } from '../../ui/GoalCard';
import { BarChart, type ChartBar } from '../../ui/BarChart';
import { Icon, ListGroup, ListItem, SectionLabel, Stat, Title } from '../../ui/components';
import { distanceUnit, distanceValue, duration, rideDate, speedUnit, speedValue, elevationUnit, elevationValue } from '../../ui/format';
import { SampleRideCard } from '../../sample/SampleRideCard';
import { colors, radius, space, themed } from '../../ui/theme';
import { dateLocale, getLang, t, tr } from '../../i18n';

type Mode = 'week' | 'weeks';
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const kcalText = (kcal: number) => `${Math.round(kcal).toLocaleString('en-US')} kcal`;

export default function Stats() {
  const s = useS();
  const [rides, setRides] = useState<Ride[]>([]);
  const [weightKg, setWeightKg] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState<Mode>('week');
  const [selected, setSelected] = useState<number | null>(null);
  const [units] = useUnits();
  const [goalM, setGoal] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      setRides(listSavedRides());
      setWeightKg(getWeightKg());
      setGoal(getGoalM());
      setNow(Date.now());
    }, [])
  );

  // Stats use real rides only (1 km+), with GPS-cleaned climb and max speed.
  const nums = useMemo(() => counts(rides).map(rideNumbers), [rides]);
  const week = useMemo(() => thisAndLastWeek(nums, now, weightKg), [nums, now, weightKg]);
  const all = useMemo(() => totals(nums, weightKg), [nums, weightKg]);
  const cons = useMemo(() => consistency(nums, now), [nums, now]);
  const recs = useMemo(() => records(nums).best, [nums]);
  const goal = useMemo(() => goalProgress(nums, goalM, now), [nums, goalM, now]);
  const recordValue = (k: RecordKind, v: number) =>
    k === 'distance'
      ? `${distanceValue(v, units)} ${distanceUnit(units)}`
      : k === 'time'
        ? duration(v)
        : k === 'climb'
          ? `${elevationValue(v, units)} ${elevationUnit(units)}`
          : `${speedValue(v, units)} ${speedUnit(units)}`;

  const lang = getLang();
  const bars: ChartBar[] = useMemo(() => {
    if (mode === 'week') {
      return dailyBars(nums, now).map((b, i) => ({
        label: tr(DAY_NAMES[i])[0],
        a11y: tr(DAY_NAMES[i]),
        value: b.distanceM,
        current: b.current,
      }));
    }
    return weeklyBars(nums, now, 8).map((b) => {
      const date = new Date(b.from).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });
      return { label: b.current ? t('Now') : date, a11y: t('Week of {date}', { date }), value: b.distanceM, current: b.current };
    });
    // The labels are texts: made again when the language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, nums, now, lang]);

  const currentIndex = bars.findIndex((b) => b.current);
  const sel = selected ?? currentIndex;
  const fmtDist = (m: number) => (m > 0 ? distanceValue(m, units) : '0');

  const change =
    // Compare only once this week has a ride: "-100%" on a fresh Monday is just noise.
    week.previous.distanceM > 0 && week.current.distanceM > 0
      ? Math.round(((week.current.distanceM - week.previous.distanceM) / week.previous.distanceM) * 100)
      : null;

  const avgSpeed = week.current.movingMs > 0 ? week.current.distanceM / (week.current.movingMs / 1000) : null;

  const header = (
    <View style={s.dash}>
      <Title>{t('Stats')}</Title>

      {/* This week + chart */}
      <View style={s.card}>
        <View style={s.cardTop}>
          <Text style={s.cardLabel}>{t('This week')}</Text>
          <View style={s.toggle} accessibilityRole="tablist">
            {(['week', 'weeks'] as Mode[]).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  setMode(m);
                  setSelected(null);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
                style={[s.toggleItem, mode === m && s.toggleOn]}
              >
                <Text style={[s.toggleText, mode === m && { color: colors.onFill }]}>{m === 'week' ? t('7 days') : t('8 weeks')}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={s.bigRow}>
          <Text style={s.big}>
            {distanceValue(week.current.distanceM, units)}
            <Text style={s.bigUnit}> {distanceUnit(units)}</Text>
          </Text>
          {change !== null ? (
            <View style={s.change} accessible accessibilityLabel={t('{pct}% versus last week', { pct: change })}>
              <Icon
                name={change >= 0 ? 'trending-up' : 'trending-down'}
                size={18}
                color={change >= 0 ? colors.primary : colors.warning}
              />
              <Text style={[s.changeText, { color: change >= 0 ? colors.primary : colors.warning }]}>
                {change >= 0 ? '+' : ''}
                {change}%
              </Text>
            </View>
          ) : null}
        </View>

        <BarChart bars={bars} selected={sel} onSelect={setSelected} format={fmtDist} />
      </View>

      <GoalCard goal={goal} streak={cons.streak} units={units} onChange={setGoal} />

      {/* Consistency */}
      <SectionLabel>{t('Consistency')}</SectionLabel>
      <View style={s.card}>
        <View style={s.statRow}>
          <Stat label={t('Streak')} value={String(cons.streak)} unit={cons.streak === 1 ? t('week') : t('weeks')} />
          <Stat label={t('Best streak')} value={String(cons.bestStreak)} unit={cons.bestStreak === 1 ? t('week') : t('weeks')} />
          <Stat label={t('Last 8 weeks')} value={`${cons.activeWeeks}/8`} unit={t('active')} />
        </View>
      </View>

      {/* Personal records */}
      <SectionLabel>{t('Personal records')}</SectionLabel>
      <ListGroup>
        {(['distance', 'time', 'climb', 'speed'] as RecordKind[]).map((k) => {
          const b = recs[k];
          return (
            <ListItem
              key={k}
              icon="trophy"
              label={tr(RECORD_LABEL[k])}
              value={b ? recordValue(k, b.value) : '—'}
              onPress={b ? () => router.push(`/summary/${b.rideId}`) : undefined}
            />
          );
        })}
      </ListGroup>

      {/* Health */}
      <SectionLabel>{t('Health · this week')}</SectionLabel>
      <ListGroup>
        <ListItem
          icon="local-fire-department"
          label={t('Calories')}
          value={week.current.kcal !== null ? `≈ ${kcalText(week.current.kcal)}` : t('Set weight')}
          valueTone={week.current.kcal === null ? 'good' : undefined}
          onPress={week.current.kcal === null ? () => router.push('/weight') : undefined}
        />
        <ListItem icon="timer" label={t('Active time')} value={duration(week.current.movingMs)} />
        <ListItem icon="directions-bike" label={t('Rides')} value={String(week.current.rides)} />
        <ListItem icon="speed" label={t('Avg speed')} value={`${speedValue(avgSpeed, units)} ${speedUnit(units)}`} />
      </ListGroup>

      {/* All time */}
      <SectionLabel>{t('All time')}</SectionLabel>
      <View style={s.card}>
        <View style={s.statRow}>
          <Stat label={t('Distance')} value={distanceValue(all.distanceM, units)} unit={distanceUnit(units)} />
          <Stat label={t('Rides')} value={String(all.rides)} />
          <Stat label={t('Time')} value={duration(all.movingMs)} />
        </View>
        <View style={s.statRow}>
          <Stat label={t('Longest')} value={distanceValue(all.longestM, units)} unit={distanceUnit(units)} />
          <Stat label={t('Top speed')} value={speedValue(all.maxSpeedMps || null, units)} unit={speedUnit(units)} />
          <Stat label={t('Calories')} value={all.kcal !== null ? Math.round(all.kcal).toLocaleString('en-US') : '—'} unit="kcal" />
        </View>
      </View>

      <SectionLabel>{t('Rides')}</SectionLabel>
    </View>
  );

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      {rides.length === 0 ? (
        <View style={s.emptyWrap}>
          <View style={s.dash}>
            <Title>{t('Stats')}</Title>
          </View>
          <View style={s.empty}>
            <Icon name="directions-bike" size={48} color={colors.text2} />
            <Text style={s.emptyTitle}>{t('No rides yet')}</Text>
            <SampleRideCard units={units} />
          </View>
        </View>
      ) : (
        <FlatList
          data={rides}
          keyExtractor={(r) => String(r.id)}
          ListHeaderComponent={header}
          contentContainerStyle={s.list}
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [s.item, pressed && { opacity: 0.7 }]}
              onPress={() => router.push(`/summary/${item.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${distanceValue(item.distanceM, units)} ${distanceUnit(units)}`}
            >
              <View style={s.itemIcon}>
                <Icon name="directions-bike" size={22} color={colors.onSoft} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.itemTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={s.itemDate}>{rideDate(item.startedAt)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.itemDistance}>
                  {distanceValue(item.distanceM, units)} <Text style={s.itemUnit}>{distanceUnit(units)}</Text>
                </Text>
                <Text style={s.itemDate}>{duration(item.movingMs)}</Text>
              </View>
              {item.gapCount > 0 ? <Icon name="gps-off" size={18} color={colors.warning} /> : null}
              <Icon name="chevron-right" color={colors.text2} />
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  dash: { gap: space.m, paddingBottom: space.xs, paddingTop: space.s },
  list: { padding: space.l, gap: space.s, paddingBottom: space.xl * 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    padding: space.l,
    gap: space.m,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardLabel: { color: colors.text2, fontSize: 15, fontWeight: '600' },
  toggle: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: 999, padding: 3 },
  toggleItem: { paddingHorizontal: space.m, paddingVertical: 6, borderRadius: 999 },
  toggleOn: { backgroundColor: colors.fill },
  toggleText: { color: colors.text2, fontSize: 13, fontWeight: '700' },
  bigRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  big: { color: colors.text, fontSize: 44, fontWeight: '900', fontStyle: 'italic' },
  bigUnit: { fontSize: 20, fontStyle: 'normal', fontWeight: '700' },
  change: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10 },
  changeText: { fontSize: 15, fontWeight: '800' },
  statRow: { flexDirection: 'row', gap: space.m },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    padding: space.m,
    minHeight: 72,
  },
  itemIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  itemDate: { color: colors.text2, fontSize: 13 },
  itemDistance: { color: colors.text, fontSize: 20, fontWeight: '800', fontStyle: 'italic' },
  itemUnit: { fontSize: 13, fontStyle: 'normal' },
  emptyWrap: { flex: 1, padding: space.l },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.m, padding: space.xl },
  emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
})
);
