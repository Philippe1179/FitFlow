import { describe, expect, it } from 'vitest';
import { getNextWeight } from '@/lib/next-weight';
import { LBS, set, workout } from './helpers';

const bench = { name: 'Bench', sets: 3, reps: '6-8' };
const after = (sets: ReturnType<typeof set>[], unit: 'kg' | 'lbs' = 'kg', exercise = bench) =>
  getNextWeight(exercise, [workout('2026-01-01T12:00:00Z', { Bench: sets })], unit);
const three = (weight: number, reps: number) => [set(weight, reps), set(weight, reps), set(weight, reps)];

describe('getNextWeight', () => {
  it('has nothing to say about a new exercise', () => {
    expect(getNextWeight(bench, [], 'kg')).toBeNull();
  });

  it('suggests more after the top of the rep range on every set', () => {
    expect(after(three(135 * LBS, 8), 'lbs')).toEqual({ last: '135 lbs x 8, 8, 8', next: 140 });
    expect(after(three(60, 9))?.next).toBe(62.5);
  });

  it('uses smaller steps for light weights', () => {
    expect(after(three(15 * LBS, 8), 'lbs')?.next).toBe(17.5);
    expect(after(three(8, 8))?.next).toBe(9);
  });

  it('stays put after a missed rep or a skipped set', () => {
    expect(after([set(60, 8), set(60, 8), set(60, 7)])).toEqual({ last: '60 kg x 8, 8, 7', next: null });
    expect(after([set(60, 8), set(60, 8), set(60, 8, false)])?.next).toBeNull();
  });

  it('does not guess when the weights varied, there was no weight, or the target is not a number', () => {
    expect(after([set(50, 8), set(60, 8), set(60, 8)])).toEqual({ last: '50 x 8, 60 x 8, 60 x 8 (kg)', next: null });
    expect(after(three(0, 8))).toEqual({ last: '8, 8, 8 reps', next: null });
    expect(after(three(20, 60), 'kg', { ...bench, reps: '30 sec' })?.next).toBeNull();
    expect(after(three(20, 20), 'kg', { ...bench, reps: 'AMRAP' })?.next).toBeNull();
  });

  it('understands other ways to write a rep target', () => {
    for (const reps of ['8', '8 reps', '6–8', '6 to 8', '8 per side', '8/leg']) {
      expect(after(three(60, 8), 'kg', { ...bench, reps })?.next, reps).toBe(62.5);
    }
  });

  it('uses the most recent workout with completed sets', () => {
    const past = [
      workout('2026-01-08T12:00:00Z', { Bench: three(70, 5) }),
      workout('2026-01-15T12:00:00Z', { bench: [set(80, 8, false)] }),
      workout('2026-01-01T12:00:00Z', { Bench: three(60, 8) }),
    ];
    expect(getNextWeight(bench, past, 'kg')).toEqual({ last: '70 kg x 5, 5, 5', next: null });
  });
});
