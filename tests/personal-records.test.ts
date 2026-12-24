import { describe, expect, it } from 'vitest';
import { findNewRecords, formatRecord } from '@/lib/personal-records';
import { LBS, set, workout } from './helpers';

const find = (today: ReturnType<typeof set>[], before: ReturnType<typeof set>[]) =>
  findNewRecords(workout('2026-01-08T12:00:00Z', { Bench: today }).exercises, [workout('2026-01-01T12:00:00Z', { Bench: before })], []);

describe('findNewRecords', () => {
  it('does not count the first time as a record', () => {
    expect(findNewRecords(workout('2026-01-01T12:00:00Z', { Bench: [set(60, 8)] }).exercises, [], [])).toEqual([]);
  });

  it('counts a heavier weight, or more reps at the same weight', () => {
    expect(find([set(50, 10), set(62, 3)], [set(60, 8)])).toEqual([{ exerciseName: 'Bench', weight: 62, reps: 3 }]);
    expect(find([set(60, 9)], [set(60, 8)])).toHaveLength(1);
    expect(find([set(0, '12')], [set(0, '10')])).toHaveLength(1);
  });

  it('ignores a repeat, a lighter weight, rounding between units and unticked sets', () => {
    expect(find([set(60, 8)], [set(60, 8)])).toEqual([]);
    expect(find([set(50, 20)], [set(60, 8)])).toEqual([]);
    expect(find([set(61.24, 8)], [set(135 * LBS, 8)])).toEqual([]);
    expect(find([set(100, 8, false)], [set(60, 8)])).toEqual([]);
  });

  it('must also beat records added by hand', () => {
    const today = workout('2026-01-08T12:00:00Z', { 'bench ': [set(65, 5)] }).exercises;
    const byHand = { id: '1', date: '2026-01-01T12:00:00Z', exerciseName: 'Bench', weight: 70, reps: 1 };
    expect(findNewRecords(today, [workout('2026-01-01T12:00:00Z', { Bench: [set(60, 8)] })], [byHand])).toEqual([]);
  });
});

it('formats records in the chosen unit', () => {
  expect(formatRecord({ weight: 135 * LBS, reps: 8 }, 'lbs')).toBe('135 lbs x 8 reps');
  expect(formatRecord({ weight: 0, reps: 1 })).toBe('1 rep');
});
