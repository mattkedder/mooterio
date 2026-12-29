import { describe, expect, it } from '@jest/globals';
import { bmi, bmiLabel, riderScore } from '../plan/body';

const DAY = 86_400_000;
const NOW = new Date(2027, 2, 1, 12).getTime();
const ride = (daysAgo: number, km: number) => ({ startedAt: NOW - daysAgo * DAY, distanceM: km * 1000 });

describe('body mass index', () => {
  it('is weight over height squared', () => {
    expect(bmi(70, 175)).toBe(22.9);
    expect(bmi(90, 170)).toBe(31.1);
  });
  it('needs both numbers', () => {
    expect(bmi(null, 175)).toBeNull();
    expect(bmi(70, null)).toBeNull();
  });
  it('names the WHO ranges', () => {
    expect(bmiLabel(18.4)).toBe('Below range');
    expect(bmiLabel(22.9)).toBe('Healthy range');
    expect(bmiLabel(25)).toBe('Above range');
    expect(bmiLabel(31.1)).toBe('Well above range');
  });
});

describe('rider score', () => {
  it('is zero without rides', () => {
    expect(riderScore([], NOW)).toMatchObject({ score: 0, label: 'Getting started' });
  });
  it('only looks at the last four weeks', () => {
    expect(riderScore([ride(40, 100), ride(29, 100)], NOW).score).toBe(0);
  });
  it('adds distance, how often and the longest ride', () => {
    // 4 rides of 20 km in 4 weeks: 20 km a week (5.3) + 1 ride a week (7.5) + longest 20 km (10)
    const r = riderScore([ride(1, 20), ride(8, 20), ride(15, 20), ride(22, 20)], NOW);
    expect(r.weekKm).toBe(20);
    expect(r.ridesPerWeek).toBe(1);
    expect(r.score).toBe(23);
    expect(r.label).toBe('Casual rider');
  });
  it('tops out at 100', () => {
    const many = Array.from({ length: 28 }, (_, d) => ride(d + 0.5, 80));
    expect(riderScore(many, NOW)).toMatchObject({ score: 100, label: 'Very strong rider' });
  });
});
