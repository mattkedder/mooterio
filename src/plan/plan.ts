/**
 * The yearly plan: a few questions about how someone rides, turned into a distance goal for
 * the year and a weekly goal that adds up to it. Pure functions, local time.
 */
import type { Units } from '../domain/types';
import { counts } from '../metrics/progress';

/** Index of the chosen option per question, in the order of QUESTIONS. */
export type Answers = { now: number; distance: number; days: number; aim: number };
export type QuestionId = keyof Answers;

export type Question = { id: QuestionId; title: string; options: (units: Units) => string[] };

const same = (labels: string[]) => () => labels;

export const QUESTIONS: Question[] = [
  {
    id: 'now',
    title: 'How much do you ride now?',
    options: same(['Just starting', 'About once a week', '2–3 times a week', 'Almost every day']),
  },
  {
    id: 'distance',
    title: 'How far is a normal ride?',
    options: (u) =>
      u === 'metric'
        ? ['Under 15 km', '15–30 km', '30–60 km', 'Over 60 km']
        : ['Under 10 mi', '10–20 mi', '20–40 mi', 'Over 40 mi'],
  },
  {
    id: 'days',
    title: 'How many days a week can you ride?',
    options: same(['1 day', '2 days', '3 days', '4 or more']),
  },
  {
    id: 'aim',
    title: 'What matters most to you this year?',
    options: same(['Ride more often', 'Go further', 'Explore new places', 'Get fitter']),
  },
];

/** Rides a week someone does today, per answer to "now". */
const RIDES_NOW = [0, 1, 2, 4];
/** Most rides a week a plan asks for, per answer to "now": about double, because a goal that is dropped in February helps nobody. */
const RIDES_MAX = [2, 2, 4, 6];
/** A normal ride in km, per answer to "distance". */
const RIDE_KM = [10, 22, 45, 75];
/** Someone who just starts does not ride 60 km every time yet, whatever they answer. */
const BEGINNER_RIDE_KM = 22;
/** A year has holidays, rain and busy weeks: the plan counts on riding this many of the 52. */
export const RIDING_WEEKS = 44;
/** "Ride more often": fewer weeks off. */
export const RIDING_WEEKS_OFTEN = 48;

const DAY = 86_400_000;

export type Effort = 'easier' | 'planned' | 'harder';
const EFFORT: Record<Effort, number> = { easier: 0.8, planned: 1, harder: 1.25 };

export type Plan = {
  year: number;
  /** Distance to ride in the year, in metres. */
  yearM: number;
  /** Distance to ride each week to get there, in metres. */
  weekM: number;
  ridesPerWeek: number;
  /** Riding weeks the goal counts on, and the weeks there are, from the start to the end of the year. */
  ridingWeeks: number;
  ofWeeks: number;
  /** When the plan starts, and what was already ridden that year by then. The pace is counted from here. */
  startsAt: number;
  startM: number;
  /** What kind of rider the answers describe, e.g. "Steady Explorer". */
  title: string;
  answers: Answers;
  effort: Effort;
  createdAt: number;
};

const roundTo = (v: number, step: number) => Math.max(step, Math.round(v / step) * step);
/** Round numbers people can remember: 650, 2,400, 7,500. */
const niceYearKm = (km: number) => roundTo(km, km < 1000 ? 50 : km < 5000 ? 100 : 250);

/** In December people plan the year ahead; the rest of the time, the year they are in. */
export function planYear(now: number): number {
  const d = new Date(now);
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
}

/** A plan counts until its year is over; after that it is time for a new one. */
export const isCurrent = (plan: Plan, now: number) => plan.year >= new Date(now).getFullYear();

/** The year new answers are for: the year of a running plan, so December does not cut it short. */
export function yearToPlan(plan: Plan | null, now: number): number {
  const year = new Date(now).getFullYear();
  return plan?.year === year ? year : planYear(now);
}

type Rides = { startedAt: number; distanceM: number }[];
const yearStart = (year: number) => new Date(year, 0, 1).getTime();

/** Distance ridden in a year. */
export function riddenIn(year: number, rides: Rides): number {
  return counts(rides)
    .filter((r) => r.startedAt >= yearStart(year) && r.startedAt < yearStart(year + 1))
    .reduce((s, r) => s + r.distanceM, 0);
}

/** What someone's own rides of the last eight weeks already answer. Nothing with fewer than three rides. */
export function answersFromRides(rides: Rides, now: number): Partial<Answers> {
  const recent = counts(rides).filter((r) => r.startedAt > now - 56 * DAY && r.startedAt <= now);
  if (recent.length < 3) return {};
  const weeks = Math.max(1, (now - Math.min(...recent.map((r) => r.startedAt))) / (7 * DAY));
  const perWeek = recent.length / weeks;
  const km = recent.map((r) => r.distanceM / 1000).sort((a, b) => a - b)[Math.floor(recent.length / 2)];
  return {
    now: perWeek < 0.5 ? 0 : perWeek < 1.5 ? 1 : perWeek < 3.5 ? 2 : 3,
    distance: km < 15 ? 0 : km < 30 ? 1 : km < 60 ? 2 : 3,
  };
}

const LEVELS: [number, string][] = [
  [40, 'Easy-going'],
  [100, 'Steady'],
  [200, 'Strong'],
  [Infinity, 'Big-mile'],
];
const KINDS = ['Regular', 'Distance Rider', 'Explorer', 'Fitness Rider'];

/** What to keep in mind, per answer to "aim". */
export const AIM_TIPS = [
  'Fewer weeks off: little and often adds up.',
  'Each ride a little longer than you are used to.',
  'Try one new route every month.',
  'Aim for 150 minutes of riding a week.',
] as const;

type Options = { effort?: Effort; year?: number; rides?: Rides };

/**
 * The plan that follows from the answers. It starts from what the rider can give (days) and what
 * they do today. Set later in the year, it covers what is left of it, on top of what was already ridden.
 */
export function makePlan(answers: Answers, now: number, { effort = 'planned', year = planYear(now), rides = [] }: Options = {}): Plan {
  const ridesPerWeek = Math.min(answers.days + 1, RIDES_MAX[answers.now]);
  const rideKm = RIDES_NOW[answers.now] ? RIDE_KM[answers.distance] : Math.min(RIDE_KM[answers.distance], BEGINNER_RIDE_KM);
  const further = answers.aim === 1 ? 1.15 : 1; // "Go further": a little more per ride
  const weekKm = roundTo(ridesPerWeek * rideKm * further * EFFORT[effort], 5);

  const startsAt = Math.max(now, yearStart(year));
  const left = (yearStart(year + 1) - startsAt) / (yearStart(year + 1) - yearStart(year));
  const ridingWeeks = Math.max(1, Math.round((answers.aim === 0 ? RIDING_WEEKS_OFTEN : RIDING_WEEKS) * left));
  const startM = riddenIn(year, rides);
  let yearKm = niceYearKm(startM / 1000 + weekKm * ridingWeeks);
  if (yearKm * 1000 <= startM) yearKm = Math.ceil(startM / 1000 + weekKm); // rounding must not end the goal at once

  const level = LEVELS.find(([max]) => weekKm < max)![1];
  return {
    year,
    yearM: yearKm * 1000,
    weekM: weekKm * 1000,
    ridesPerWeek,
    ridingWeeks,
    ofWeeks: Math.max(ridingWeeks, Math.round(52 * left)),
    startsAt,
    startM,
    title: `${level} ${KINDS[answers.aim]}`,
    answers,
    effort,
    createdAt: now,
  };
}

export type YearProgress = {
  doneM: number;
  goalM: number;
  ratio: number;
  /** Where an even pace would be today, in metres. */
  paceM: number;
  /** Days until the plan's year starts; 0 once it has. */
  startsInDays: number;
};

/** Distance ridden in the plan's year so far, against the goal and an even pace since the plan started. */
export function yearProgress(rides: Rides, plan: Plan, now: number): YearProgress {
  const from = yearStart(plan.year);
  const to = yearStart(plan.year + 1);
  const doneM = riddenIn(plan.year, rides);
  const startsAt = plan.startsAt ?? from; // plans from before these were kept
  const startM = plan.startM ?? 0;
  const elapsed = Math.min(1, Math.max(0, (now - startsAt) / (to - startsAt)));
  return {
    doneM,
    goalM: plan.yearM,
    ratio: doneM / plan.yearM,
    paceM: startM + (plan.yearM - startM) * elapsed,
    startsInDays: now < from ? Math.ceil((from - now) / DAY) : 0,
  };
}

/** A whole distance in the rider's units with thousands separators: "2,400 km". */
export function wholeDistance(m: number, units: Units): string {
  const v = Math.round(m / (units === 'metric' ? 1000 : 1609.344));
  return `${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ${units === 'metric' ? 'km' : 'mi'}`;
}
