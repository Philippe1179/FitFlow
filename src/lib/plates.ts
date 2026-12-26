import type { Exercise, PlateSetup, UserProfile } from '@/lib/types';

type Unit = 'kg' | 'lbs';
/** A weight the user can put on the bar, with the plates for one side, heaviest first. */
export type BarLoad = { weight: number; plates: number[] };

export const PLATE_SIZES: Record<Unit, number[]> = {
  lbs: [45, 35, 25, 15, 10, 5, 2.5, 1.25],
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
};

/** Used until the user says what they own. */
const STANDARD_SETUP: Record<Unit, PlateSetup> = {
  lbs: { bar: 45, pairs: { '45': 4, '35': 1, '25': 1, '15': 0, '10': 2, '5': 1, '2.5': 1, '1.25': 0 } },
  kg: { bar: 20, pairs: { '25': 2, '20': 4, '15': 1, '10': 1, '5': 1, '2.5': 1, '1.25': 1 } },
};

export const getPlateSetup = (profile: Pick<UserProfile, 'plateSetups'> | null, unit: Unit) =>
  profile?.plateSetups?.[unit] ?? STANDARD_SETUP[unit];

/** Fewer plates is less work. With the same number, start with the heavier plate. */
const isSimpler = (a: number[], b: number[]) => {
  if (a.length !== b.length) return a.length < b.length;
  const i = a.findIndex((plate, index) => plate !== b[index]);
  return i !== -1 && a[i] > b[i];
};

/** Every weight these plates can make, lightest first. */
export const getBarLoads = ({ bar, pairs }: PlateSetup): BarLoad[] => {
  // From the weight on one side to its plates.
  let sides = new Map<number, number[]>([[0, []]]);
  const sizes = Object.keys(pairs).map(Number).sort((a, b) => b - a);
  for (const size of sizes) {
    const next = new Map(sides);
    for (const [weight, plates] of sides) {
      for (let count = 1; count <= pairs[size]; count++) {
        const option = [...plates, ...Array<number>(count).fill(size)];
        const current = next.get(weight + size * count);
        if (!current || isSimpler(option, current)) next.set(weight + size * count, option);
      }
    }
    sides = next;
  }
  return [...sides]
    .map(([side, plates]) => ({ weight: bar + side * 2, plates }))
    .sort((a, b) => a.weight - b.weight);
};

/** The load for a weight, or the closest ones on either side when the plates can't make it. */
export const findLoad = (loads: BarLoad[], weight: number) => ({
  exact: loads.find((load) => Math.abs(load.weight - weight) < 0.05) ?? null,
  below: loads.findLast((load) => load.weight < weight) ?? null,
  above: loads.find((load) => load.weight > weight) ?? null,
});

const WARM_UP_STEPS = [
  { share: 0.5, reps: 5 },
  { share: 0.7, reps: 3 },
  { share: 0.85, reps: 1 },
];

/** Lighter sets that build up to `weight`. Empty when it's too light to need them. */
export const getWarmUpSets = (loads: BarLoad[], weight: number): (BarLoad & { reps: number })[] => {
  const [bar] = loads;
  if (weight < bar.weight * 1.5) return [];
  const sets = [{ ...bar, reps: 10 }];
  for (const { share, reps } of WARM_UP_STEPS) {
    const target = weight * share;
    // A warm-up can be a little off, so take the one with the fewest plates to change.
    const [load] = loads
      .filter((option) => Math.abs(option.weight - target) <= weight * 0.05)
      .sort(
        (a, b) =>
          a.plates.length - b.plates.length || Math.abs(a.weight - target) - Math.abs(b.weight - target)
      );
    if (load && load.weight - sets[sets.length - 1].weight >= weight * 0.1) sets.push({ ...load, reps });
  }
  return sets;
};

const BARBELL = /\bbarbell/i;
const OTHER_EQUIPMENT =
  /dumbbell|\bdbs?\b|kettlebell|\bkb\b|cable|machine|smith|\bbands?\b|body ?weight|goblet|\bez\b|trap bar|hex bar|landmine|leg press/i;
const USUALLY_BARBELL =
  /bench press|\bsquats?\b|deadlift|\brdls?\b|(overhead|military|strict|push) press|(bent[- ]over|pendlay) row|hip thrust|power clean/i;
const USUALLY_NOT = /split|jump|pistol|sissy|wall|single[- ]leg|one[- ]leg/i;

/** Guesses from the plan's own words. A swapped exercise keeps the old suggestion, so its name counts first. */
export const isBarbellLift = ({ name, weightOrOption }: Pick<Exercise, 'name' | 'weightOrOption'>) => {
  for (const text of [name, weightOrOption]) {
    if (BARBELL.test(text)) return true;
    if (OTHER_EQUIPMENT.test(text)) return false;
  }
  return USUALLY_BARBELL.test(name) && !USUALLY_NOT.test(name);
};
