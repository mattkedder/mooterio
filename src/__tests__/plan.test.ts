import { describe, expect, it } from '@jest/globals';
import { AIM_TIPS, answersFromRides, isCurrent, makePlan, planYear, QUESTIONS, wholeDistance, yearProgress, yearToPlan } from '../plan/plan';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const NOW = at(2026, 12, 29);

describe('yearly plan', () => {
  it('plans the coming year in December, the current year otherwise', () => {
    expect(planYear(at(2026, 12, 29))).toBe(2027);
    expect(planYear(at(2027, 1, 2))).toBe(2027);
    expect(planYear(at(2027, 6, 15))).toBe(2027);
  });

  it('gives a beginner a gentle goal even when they offer many days', () => {
    const p = makePlan({ now: 0, distance: 0, days: 3, aim: 0 }, NOW);
    expect(p.ridesPerWeek).toBe(2); // not four rides a week from a standing start
    expect(p.weekM).toBe(20_000);
    expect(p.yearM).toBe(950_000);
    expect(p.title).toBe('Easy-going Regular');
  });

  it('never plans more rides than the days offered', () => {
    const p = makePlan({ now: 3, distance: 2, days: 0, aim: 2 }, NOW);
    expect(p.ridesPerWeek).toBe(1);
    expect(p.weekM).toBe(45_000);
    expect(p.title).toBe('Steady Explorer');
  });

  it('adds up: the weekly goal over the riding weeks is the yearly goal, in round numbers', () => {
    for (let now = 0; now < 4; now++)
      for (let distance = 0; distance < 4; distance++)
        for (let days = 0; days < 4; days++)
          for (let aim = 0; aim < 4; aim++) {
            const p = makePlan({ now, distance, days, aim }, NOW);
            const exact = (p.weekM / 1000) * p.ridingWeeks;
            expect((p.weekM / 1000) % 5).toBe(0);
            expect((p.yearM / 1000) % 50).toBe(0);
            expect(Math.abs(p.yearM / 1000 - exact)).toBeLessThanOrEqual(125);
          }
  });

  it('makes the goal smaller or bigger on request', () => {
    const a = { now: 2, distance: 1, days: 2, aim: 1 };
    const easier = makePlan(a, NOW, { effort: 'easier' });
    const planned = makePlan(a, NOW);
    const harder = makePlan(a, NOW, { effort: 'harder' });
    expect(easier.yearM).toBeLessThan(planned.yearM);
    expect(harder.yearM).toBeGreaterThan(planned.yearM);
    expect(planned.ridesPerWeek).toBe(3);
  });

  it('has four options for every question, in both units', () => {
    for (const q of QUESTIONS) {
      expect(q.options('metric')).toHaveLength(4);
      expect(q.options('imperial')).toHaveLength(4);
    }
  });

  it('counts only rides in the plan year and tells how long until it starts', () => {
    const plan = makePlan({ now: 1, distance: 1, days: 1, aim: 0 }, NOW); // 2027
    const rides = [
      { startedAt: at(2026, 12, 30), distanceM: 30_000 }, // the year before
      { startedAt: at(2027, 1, 3), distanceM: 25_000 },
      { startedAt: at(2027, 1, 5), distanceM: 500 }, // too short to count
      { startedAt: at(2027, 2, 1), distanceM: 40_000 },
    ];
    const before = yearProgress(rides, plan, NOW);
    expect(before.startsInDays).toBe(3);
    expect(before.paceM).toBe(0);
    const mid = yearProgress(rides, plan, at(2027, 7, 2));
    expect(mid.doneM).toBe(65_000);
    expect(mid.startsInDays).toBe(0);
    expect(mid.paceM / plan.yearM).toBeCloseTo(0.5, 1);
  });

  it('keeps a beginner gentle whatever distance they answer', () => {
    const p = makePlan({ now: 0, distance: 3, days: 3, aim: 0 }, NOW);
    expect(p.weekM).toBe(45_000);
  });

  it('starts from today when set during the year: nobody begins behind', () => {
    const now = at(2027, 7, 2);
    const rides = [{ startedAt: at(2027, 3, 1), distanceM: 300_000 }];
    const answers = { now: 1, distance: 1, days: 1, aim: 2 };
    const p = makePlan(answers, now, { rides });
    expect(p.ridingWeeks).toBe(22);
    expect(p.ofWeeks).toBe(26);
    expect(p.yearM).toBe(1_300_000); // 300 ridden + 22 weeks of 45
    const start = yearProgress(rides, p, now);
    expect(start.paceM).toBe(start.doneM);
    expect(yearProgress(rides, p, at(2027, 12, 31)).paceM).toBeGreaterThan(1_290_000);
    // Close to the end there is still something to ride.
    const late = makePlan(answers, at(2027, 12, 30), { year: 2027, rides: [{ startedAt: at(2027, 3, 1), distanceM: 1_240_000 }] });
    expect(late.yearM).toBeGreaterThan(1_240_000);
  });

  it('runs until the year is over, then makes room for a new one', () => {
    const p = makePlan({ now: 1, distance: 1, days: 1, aim: 0 }, NOW);
    expect(isCurrent(p, NOW)).toBe(true);
    expect(isCurrent(p, at(2027, 12, 31))).toBe(true);
    expect(isCurrent(p, at(2028, 1, 1))).toBe(false);
    expect(yearToPlan(p, at(2027, 12, 20))).toBe(2027); // not cut short in December
    expect(yearToPlan(p, at(2028, 1, 1))).toBe(2028);
    expect(yearToPlan(null, NOW)).toBe(2027);
  });

  it('reads the first answers from recent rides', () => {
    const ride = (daysAgo: number, km: number) => ({ startedAt: NOW - daysAgo * 86_400_000, distanceM: km * 1000 });
    expect(answersFromRides([ride(1, 20), ride(3, 20)], NOW)).toEqual({}); // too few to tell
    expect(answersFromRides([ride(1, 35), ride(8, 40), ride(15, 75), ride(20, 0.4)], NOW)).toEqual({ now: 1, distance: 2 });
    expect(answersFromRides([ride(1, 8), ride(2, 9), ride(4, 8), ride(6, 30)], NOW)).toEqual({ now: 3, distance: 0 });
  });

  it('gives every aim its own tip', () => {
    expect(new Set(AIM_TIPS).size).toBe(QUESTIONS[3].options('metric').length);
  });

  it('writes whole distances with separators', () => {
    expect(wholeDistance(2_400_000, 'metric')).toBe('2,400 km');
    expect(wholeDistance(900_000, 'metric')).toBe('900 km');
    expect(wholeDistance(1_609_344, 'imperial')).toBe('1,000 mi');
  });
});
