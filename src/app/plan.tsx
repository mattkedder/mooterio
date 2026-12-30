import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listSavedRides } from '../db/rides';
import { AIM_TIPS, answersFromRides, isCurrent, makePlan, QUESTIONS, wholeDistance, yearToPlan, type Answers, type Effort } from '../plan/plan';
import { riderScore } from '../plan/body';
import { BodyFields, fieldOk, parseHeight, parseWeight } from '../plan/BodyFields';
import { getPlan, savePlan } from '../plan/store';
import { getGoalM, getHeightCm, getWeightKg, saveHeightCm, saveWeightKg, useUnits } from '../settings/store';
import { Button, Icon, IconButton, type IconName } from '../ui/components';
import { showDialog } from '../ui/Dialog';
import { distanceUnit, distanceValue } from '../ui/format';
import { colors, radius, space, themed } from '../ui/theme';
import { t, tr } from '../i18n';

/** Welcome, one screen per question, then the result. */
/** After the questions: height and weight (may be skipped), then the result. */
const BODY = QUESTIONS.length + 1;
const RESULT = BODY + 1;
/** A picture for every answer, in the order of the options. */
const OPTION_ICONS: Record<keyof Answers, IconName[]> = {
  now: ['sprout', 'directions-bike', 'repeat', 'local-fire-department'],
  distance: ['map-pin', 'route', 'trending-up', 'mountain'],
  days: ['calendar', 'calendar', 'calendar', 'calendar'],
  aim: ['repeat', 'trending-up', 'explore', 'heart-pulse'],
};
const EFFORTS: Effort[] = ['easier', 'planned', 'harder'];
const EFFORT_LABEL: Record<Effort, string> = { easier: 'Easier', planned: 'Just right', harder: 'Harder' };

/**
 * The yearly plan: a few taps about how you ride, and the answer comes back as a goal.
 * Opens by itself the first time (see _layout), and again from Home or Settings to redo it.
 */
export default function PlanScreen() {
  const s = useS();
  const [units] = useUnits();
  const [existing] = useState(() => getPlan());
  const [now] = useState(() => Date.now());
  const [step, setStep] = useState(0);
  const [rides] = useState(() => listSavedRides());
  const hasRides = rides.length > 0;
  const [height, setHeight] = useState(() => String(getHeightCm() ?? ''));
  const [weight, setWeight] = useState(() => String(getWeightKg() ?? ''));
  const heightCm = parseHeight(height);
  const weightKg = parseWeight(weight);
  const bodyOk = fieldOk(height, heightCm) && fieldOk(weight, weightKg);
  const rider = useMemo(() => riderScore(rides, now), [rides, now]);
  const again = existing !== null && isCurrent(existing, now);
  const year = yearToPlan(existing, now);
  // Around the turn of the year it is a resolution; in June it is simply this year's goal.
  const newYear = [11, 0].includes(new Date(now).getMonth());

  // Recent rides already answer the first two questions; the rider only has to agree.
  const [fromRides] = useState(() => (existing ? {} : answersFromRides(rides, now)));
  const [answers, setAnswers] = useState<Partial<Answers>>(existing?.answers ?? fromRides);
  const [effort, setEffort] = useState<Effort>(existing?.effort ?? 'planned');
  const plan = useMemo(
    () => (step === RESULT ? makePlan(answers as Answers, now, { effort, year, rides }) : null),
    [step, answers, effort, now, year, rides]
  );

  // Each step slides in; the bar on top fills up as the questions go by.
  const [enter] = useState(() => new Animated.Value(0));
  const [bar] = useState(() => new Animated.Value(0));
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.timing(bar, { toValue: step / RESULT, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [step, enter, bar]);

  // The result counts up to the goal and the rider type pops in.
  const [shownM, setShownM] = useState(0);
  const [pop] = useState(() => new Animated.Value(0));
  const goalM = plan?.yearM ?? 0;
  useEffect(() => {
    if (!goalM) return;
    const count = new Animated.Value(0);
    const sub = count.addListener(({ value }) => setShownM(value * goalM));
    Animated.timing(count, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    });
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start();
    return () => count.removeListener(sub);
  }, [goalM, pop]);

  const leave = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/')), []);
  const back = useCallback(() => {
    if (step > 0) setStep(step - 1);
    else leave();
    return true;
  }, [step, leave]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [back]);

  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (advance.current && clearTimeout(advance.current)), []);
  const choose = (id: keyof Answers, index: number) => {
    if (advance.current) return; // already on the way to the next question
    Haptics.selectionAsync().catch(() => {});
    setAnswers((a) => ({ ...a, [id]: index }));
    // A moment to see the choice light up, then on to the next one.
    advance.current = setTimeout(() => {
      advance.current = null;
      setStep((n) => n + 1);
    }, 260);
  };

  const start = () => {
    if (!plan) return;
    const save = (setWeekly: boolean) => {
      savePlan(plan, setWeekly);
      leave();
    };
    // A weekly goal the rider picked themselves is not replaced without asking.
    const own = getGoalM();
    if (own === null || own === existing?.weekM || own === plan.weekM) return save(true);
    const week = (m: number) => `${distanceValue(m, units).replace(/\.00$/, '')} ${distanceUnit(units)}`;
    showDialog(
      t('Change your weekly goal?'),
      t('It is {now} now. This plan needs {next} a week.', { now: week(own), next: wholeDistance(plan.weekM, units) }),
      [
        { text: t('Keep {distance}', { distance: week(own) }), onPress: () => save(false) },
        { text: t('Use {distance}', { distance: wholeDistance(plan.weekM, units) }), onPress: () => save(true) },
      ]
    );
  };

  const slide = { opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] };
  const question = step >= 1 && step < BODY ? QUESTIONS[step - 1] : null;
  const bodyNext = () => {
    if (!bodyOk) return;
    // What is typed is kept; an empty box changes nothing, so skipping never removes a saved number.
    if (heightCm !== null) saveHeightCm(heightCm);
    if (weightKg !== null) saveWeightKg(weightKg);
    setStep(RESULT);
  };

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon={step > 0 ? 'arrow-back' : 'close'} label={step > 0 ? t('Back') : t('Close')} onPress={back} />
        <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: RESULT, now: step }}>
          <Animated.View style={[s.fill, { transform: [{ scaleX: bar }] }]} />
        </View>
        <Text style={s.count}>{step >= 1 && step <= BODY ? `${step}/${BODY}` : ''}</Text>
      </View>

      <Animated.View style={[s.body, slide]}>
        {step === 0 ? (
          <>
            <View style={s.center}>
              <View style={s.badge}>
                <Icon name="trophy" size={44} color={colors.onFill} />
              </View>
              <Text style={s.kicker}>{year}</Text>
              <Text style={s.title}>{again ? t('Plan your year again') : newYear ? t('New year, new you') : t('Set your goal')}</Text>
              <Text style={s.text}>
                {t('{n} quick questions about how you ride. Your answers become a goal for {year} that fits you.', { n: QUESTIONS.length, year })}
              </Text>
            </View>
            <Button label={t("Let's go")} icon="play-arrow" size="large" onPress={() => setStep(1)} />
            {!again ? <Button label={t('Later')} variant="secondary" onPress={leave} /> : null}
          </>
        ) : question ? (
          <>
            <Text style={s.question}>{tr(question.title)}</Text>
            {fromRides[question.id] !== undefined ? <Text style={s.note}>{t('Filled in from your recent rides.')}</Text> : null}
            <View style={s.options}>
              {question.options(units).map((label, i) => {
                const picked = answers[question.id] === i;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: picked }}
                    onPress={() => choose(question.id, i)}
                    style={({ pressed }) => [s.option, picked && s.optionPicked, pressed && s.optionPressed]}
                  >
                    <View style={[s.optionIcon, picked && s.optionIconPicked]}>
                      <Icon name={OPTION_ICONS[question.id][i]} size={24} color={picked ? colors.onFill : colors.primary} />
                    </View>
                    <Text style={[s.optionText, picked && s.optionTextPicked]}>{tr(label)}</Text>
                    {picked ? <Icon name="check-circle" size={26} color={colors.onFill} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : step === BODY ? (
          <>
            <Text style={s.question}>{t('Your height and weight')}</Text>
            <Text style={s.note}>{t('For your body mass index and better calorie numbers. Stays on this phone. You can skip it.')}</Text>
            <BodyFields height={height} weight={weight} onHeight={setHeight} onWeight={setWeight} onSubmit={bodyNext} />
            <Button
              label={height.trim() === '' && weight.trim() === '' ? t('Skip') : t('Next')}
              icon="chevron-right"
              size="large"
              onPress={bodyNext}
              disabled={!bodyOk}
            />
          </>
        ) : plan ? (
          <>
            <View style={s.center}>
              <Animated.View style={[s.badge, s.badgeSmall, { transform: [{ scale: pop }] }]}>
                <Icon name={OPTION_ICONS.aim[plan.answers.aim]} size={36} color={colors.onFill} />
              </Animated.View>
              <Text style={s.kicker}>{t('You are a')}</Text>
              <Animated.Text style={[s.rider, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
                {tr(plan.title)}
              </Animated.Text>
              <Text style={s.kicker}>{t('Your {year} goal', { year: plan.year })}</Text>
              <Text style={s.goal} accessibilityLabel={wholeDistance(plan.yearM, units)}>
                {wholeDistance(shownM, units)}
              </Text>
              <View style={s.facts}>
                <Fact icon="route" value={wholeDistance(plan.weekM, units)} label={t('a week')} />
                <Fact icon="directions-bike" value={`${plan.ridesPerWeek}×`} label={plan.ridesPerWeek === 1 ? t('ride a week') : t('rides a week')} />
                <Fact icon="calendar" value={String(plan.ridingWeeks)} label={t('weeks of {n}', { n: plan.ofWeeks })} />
              </View>
              <View style={s.facts}>
                <Fact icon={OPTION_ICONS.aim[plan.answers.aim]} label={t(AIM_TIPS[plan.answers.aim])} />
                <Fact icon="speed" value={String(rider.score)} label={t('Rider score · {label}', { label: hasRides ? tr(rider.label) : t('starts with your first ride') })} />
              </View>
              <View style={s.efforts}>
                {EFFORTS.map((e) => (
                  <Pressable
                    key={e}
                    accessibilityRole="button"
                    accessibilityState={{ selected: e === effort }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setEffort(e);
                    }}
                    style={[s.effort, e === effort && s.effortPicked]}
                  >
                    <Text style={[s.effortText, e === effort && s.effortTextPicked]}>{tr(EFFORT_LABEL[e])}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <Button label={t('Start my {year}', { year: plan.year })} icon="flag" size="large" onPress={start} />
          </>
        ) : null}
      </Animated.View>
    </SafeAreaView>
  );
}

function Fact({ icon, value, label }: { icon: IconName; value?: string; label: string }) {
  const s = useS();
  return (
    <View style={s.fact}>
      <Icon name={icon} size={20} color={colors.primary} />
      {value !== undefined ? (
        <Text style={s.factValue} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
      ) : null}
      <Text style={s.factLabel}>{label}</Text>
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.s, height: 56 },
    track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
    fill: { flex: 1, borderRadius: 4, backgroundColor: colors.fill, transformOrigin: 'left' },
    count: { width: 40, textAlign: 'center', color: colors.text2, fontSize: 14, fontWeight: '700' },
    body: { flex: 1, padding: space.l, gap: space.m },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s },
    badge: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: colors.fill,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: space.l,
    },
    badgeSmall: { width: 72, height: 72, borderRadius: 36, marginBottom: space.m },
    kicker: { color: colors.primary, fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
    title: { color: colors.text, fontSize: 34, fontWeight: '900', fontStyle: 'italic', textAlign: 'center' },
    text: { color: colors.text2, fontSize: 17, lineHeight: 25, textAlign: 'center', paddingHorizontal: space.l },
    question: { color: colors.text, fontSize: 30, lineHeight: 37, fontWeight: '900', marginTop: space.l, marginBottom: space.l },
    note: { color: colors.text2, fontSize: 16, lineHeight: 23, marginTop: -space.m },
    options: { gap: space.m },
    option: {
      minHeight: 68,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.m,
      paddingHorizontal: space.m,
      borderRadius: radius.l,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    optionPressed: { transform: [{ scale: 0.97 }] },
    optionPicked: { backgroundColor: colors.fill, borderColor: colors.fill },
    optionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
    optionIconPicked: { backgroundColor: 'transparent' },
    optionText: { flex: 1, color: colors.text, fontSize: 19, fontWeight: '700' },
    optionTextPicked: { color: colors.onFill },
    rider: { color: colors.text, fontSize: 32, fontWeight: '900', fontStyle: 'italic', textAlign: 'center', marginBottom: space.m },
    goal: { color: colors.text, fontSize: 64, lineHeight: 72, fontWeight: '900', fontStyle: 'italic', fontVariant: ['tabular-nums'] },
    facts: { flexDirection: 'row', gap: space.s, marginTop: space.s, alignSelf: 'stretch' },
    fact: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.l, paddingVertical: space.m, paddingHorizontal: space.s, alignItems: 'center', gap: 4 },
    factValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
    factLabel: { color: colors.text2, fontSize: 13, textAlign: 'center' },
    efforts: { flexDirection: 'row', gap: space.s, marginTop: space.l, alignSelf: 'stretch' },
    effort: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1.5, borderColor: colors.border },
    effortPicked: { backgroundColor: colors.soft, borderColor: colors.primary },
    effortText: { color: colors.text2, fontSize: 15, fontWeight: '700' },
    effortTextPicked: { color: colors.onSoft },
  })
);
