import type { CompletedWorkout, ExerciseLog, PersonalRecord } from '@/lib/types';

type Lift = { weight: number; reps: number };

/** Weights are saved in kg, so the same number of lbs can come back slightly different. */
const SAME_WEIGHT_KG = 0.05;

/** A record is a heavier weight, or more reps at the same weight. */
const isBetter = (a: Lift, b: Lift) =>
  Math.abs(a.weight - b.weight) > SAME_WEIGHT_KG ? a.weight > b.weight : a.reps > b.reps;

const bestOf = (lifts: Lift[]) =>
  lifts.reduce<Lift | null>((best, lift) => (!best || isBetter(lift, best) ? lift : best), null);

/** Completed sets with a rep count. A weight like "bodyweight" or a time like "30 sec" can't be compared. */
const toLifts = (sets: ExerciseLog['sets']): Lift[] =>
  sets
    .filter((set) => set.completed && typeof set.weight === 'number')
    .map((set) => ({ weight: set.weight as number, reps: Number(set.reps) }))
    .filter(({ reps }) => reps > 0);

export const sameExercise = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Finds exercises where this workout beat everything logged before. The first
 * time someone does an exercise sets the mark to beat, and isn't a record.
 */
export const findNewRecords = (
  exercises: ExerciseLog[],
  pastWorkouts: CompletedWorkout[],
  pastRecords: PersonalRecord[]
): Omit<PersonalRecord, 'id' | 'date'>[] =>
  exercises.flatMap(({ exerciseName, sets }) => {
    const today = bestOf(toLifts(sets));
    const before = bestOf([
      ...pastRecords.filter((r) => sameExercise(r.exerciseName, exerciseName)),
      ...pastWorkouts
        .flatMap((w) => w.exercises)
        .filter((e) => sameExercise(e.exerciseName, exerciseName))
        .flatMap((e) => toLifts(e.sets)),
    ]);
    return today && before && isBetter(today, before) ? [{ exerciseName, ...today }] : [];
  });

/** For example "135 lbs x 8 reps", or "12 reps" when no weight was used. */
export const formatRecord = ({ weight, reps }: Lift, unit: 'kg' | 'lbs' = 'kg') => {
  const repsLabel = `${reps} ${reps === 1 ? 'rep' : 'reps'}`;
  if (weight === 0) return repsLabel;
  const shown = Math.round((unit === 'lbs' ? weight * 2.20462 : weight) * 10) / 10;
  return `${shown} ${unit} x ${repsLabel}`;
};
