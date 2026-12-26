import { expect, it } from 'vitest';
import { findLoad, getBarLoads, getPlateSetup, getWarmUpSets, isBarbellLift } from '@/lib/plates';

const standard = getBarLoads(getPlateSetup(null, 'lbs'));
const isBarbell = (name: string, weightOrOption = '') => isBarbellLift({ name, weightOrOption });

it('finds the plates for each side', () => {
  expect(findLoad(standard, 45).exact?.plates).toEqual([]);
  expect(findLoad(standard, 185).exact?.plates).toEqual([45, 25]);
  expect(findLoad(standard, 225).exact?.plates).toEqual([45, 45]);
});

it('makes every 5 lbs from a standard set, up to 315', () => {
  for (let weight = 45; weight <= 315; weight += 5) expect(findLoad(standard, weight).exact, `${weight}`).toBeTruthy();
});

it('uses only the plates the user owns, even when the biggest plate is a dead end', () => {
  const loads = getBarLoads({ bar: 45, pairs: { '25': 1, '10': 3 } });
  expect(findLoad(loads, 105).exact?.plates).toEqual([10, 10, 10]);
  expect(findLoad(loads, 185)).toMatchObject({ exact: null, below: { weight: 155 }, above: null });
  expect(findLoad(loads, 70)).toMatchObject({ exact: null, below: { weight: 65 }, above: { weight: 85 } });
  expect(findLoad(loads, 20)).toMatchObject({ exact: null, below: null, above: { weight: 45 } });
});

it('builds warm-ups that go up and stay below the working weight', () => {
  expect(getWarmUpSets(standard, 185).map(({ weight, reps }) => [weight, reps])).toEqual([
    [45, 10],
    [95, 5],
    [135, 3],
    [155, 1],
  ]);
  for (let weight = 70; weight <= 400; weight += 5) {
    const weights = getWarmUpSets(standard, weight).map((set) => set.weight);
    expect(weights).toEqual([...new Set(weights)].sort((a, b) => a - b));
    expect(Math.max(...weights)).toBeLessThan(weight);
  }
  expect(getWarmUpSets(standard, 65)).toEqual([]);
});

it('tells barbell lifts from the rest', () => {
  expect(isBarbell('Barbell Bench Press')).toBe(true);
  expect(isBarbell('Romanian Deadlift', '135 lbs')).toBe(true);
  expect(isBarbell('Floor Press', '135 lbs barbell')).toBe(true);
  expect(isBarbell('Romanian Deadlift', '25 lb dumbbells')).toBe(false);
  expect(isBarbell('Dumbbell Bench Press', 'barbell')).toBe(false);
  expect(isBarbell('Bulgarian Split Squat')).toBe(false);
  expect(isBarbell('Plank', 'bodyweight')).toBe(false);
});
