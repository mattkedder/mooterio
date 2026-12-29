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
/** A normal ride in km, per answer to "distance". */
const RIDE_KM = [10, 22, 45, 75];
/** A year has holidays, rain and busy weeks: the plan counts on riding this many of the 52. */
export const RIDING_WEEKS = 44;

export type Effort = 'easier' | 'planned' | 'harder';
const EFFORT: Record<Effort, number> = { easier: 0.8, planned: 1, harder: 1.25 };

export type Plan = {
  year: number;
  /** Distance to ride in the year, in metres. */
  yearM: number;
  /** Distance to ride each week to get there, in metres. */
  weekM: number;
  ridesPerWeek: number;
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

const LEVELS: [number, string][] = [
  [40, 'Easy-going'],
  [100, 'Steady'],
  [200, 'Strong'],
  [Infinity, 'Big-mile'],
];
const KINDS = ['Regular', 'Distance Rider', 'Explorer', 'Fitness Rider'];

/**
 * The plan that follows from the answers. It starts from what the rider can give (days) but
 * never asks for more than two extra rides a week over what they do today: a goal that is
 * dropped in February helps nobody.
 */
export function makePlan(answers: Answers, now: number, effort: Effort = 'planned'): Plan {
  const wanted = answers.days + 1;
  const ridesPerWeek = Math.max(1, Math.min(wanted, RIDES_NOW[answers.now] + 2));
  const further = answers.aim === 1 ? 1.15 : 1; // "Go further": a little more per ride
  const weekKm = roundTo(ridesPerWeek * RIDE_KM[answers.distance] * further * EFFORT[effort], 5);
  const yearKm = niceYearKm(weekKm * RIDING_WEEKS);
  const level = LEVELS.find(([max]) => weekKm < max)![1];
  return {
    year: planYear(now),
    yearM: yearKm * 1000,
    weekM: weekKm * 1000,
    ridesPerWeek,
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

const DAY = 86_400_000;

/** Distance ridden in the plan's year so far, against the goal and an even pace. */
export function yearProgress(rides: { startedAt: number; distanceM: number }[], plan: Plan, now: number): YearProgress {
  const from = new Date(plan.year, 0, 1).getTime();
  const to = new Date(plan.year + 1, 0, 1).getTime();
  const doneM = counts(rides)
    .filter((r) => r.startedAt >= from && r.startedAt < to)
    .reduce((s, r) => s + r.distanceM, 0);
  const elapsed = Math.min(1, Math.max(0, (now - from) / (to - from)));
  return {
    doneM,
    goalM: plan.yearM,
    ratio: doneM / plan.yearM,
    paceM: plan.yearM * elapsed,
    startsInDays: now < from ? Math.ceil((from - now) / DAY) : 0,
  };
}

/** A whole distance in the rider's units with thousands separators: "2,400 km". */
export function wholeDistance(m: number, units: Units): string {
  const v = Math.round(m / (units === 'metric' ? 1000 : 1609.344));
  return `${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ${units === 'metric' ? 'km' : 'mi'}`;
}
