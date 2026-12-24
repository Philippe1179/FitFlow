import { sameExercise } from '@/lib/personal-records';
import type { CompletedWorkout, Exercise } from '@/lib/types';

type Unit = 'kg' | 'lbs';

const LBS_PER_KG = 2.20462;
const toDisplay = (kg: number, unit: Unit) => Math.round((unit === 'lbs' ? kg * LBS_PER_KG : kg) * 10) / 10;

/** Small lifts go up in smaller steps: 5 lbs more is a lot on a 15 lb raise. */
const stepFor = (weight: number, unit: Unit) =>
  unit === 'lbs' ? (weight < 25 ? 2.5 : 5) : weight < 10 ? 1 : 2.5;

/** The top of a rep target such as "8-12" or "10 per side". Null for targets such as "AMRAP" or "30 sec". */
const topOfRange = (reps: string) => {
  const match = reps.trim().match(/^(\d+)(?:\s*(?:-|–|to)\s*(\d+))?(?:\s*reps?)?(?:\s*(?:\/|per|each).*)?$/i);
  return match ? Number(match[2] ?? match[1]) : null;
};

/**
 * Looks at the last time this exercise was done. `last` describes it, such as
 * "135 lbs x 8, 8, 7". `next` is a heavier weight to try, given only when every
 * planned set was done at one weight and reached the top of the rep target.
 */
export const getNextWeight = (
  exercise: Pick<Exercise, 'name' | 'sets' | 'reps'>,
  pastWorkouts: CompletedWorkout[],
  unit: Unit
): { last: string; next: number | null } | null => {
  const sets = [...pastWorkouts]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .flatMap((workout) => workout.exercises)
    .filter(({ exerciseName }) => sameExercise(exerciseName, exercise.name))
    .map((log) =>
      log.sets
        .filter((set) => set.completed && typeof set.weight === 'number' && Number(set.reps) > 0)
        .map((set) => ({ weight: toDisplay(set.weight as number, unit), reps: Number(set.reps) }))
    )
    .find((done) => done.length > 0);
  if (!sets) return null;

  const weight = sets[0].weight;
  const isOneWeight = sets.every((set) => set.weight === weight);
  const reps = sets.map((set) => set.reps).join(', ');
  const last = !isOneWeight
    ? `${sets.map((set) => `${set.weight} x ${set.reps}`).join(', ')} (${unit})`
    : weight === 0
    ? `${reps} reps`
    : `${weight} ${unit} x ${reps}`;

  const target = topOfRange(exercise.reps);
  const isReady =
    isOneWeight &&
    weight > 0 &&
    target !== null &&
    sets.length >= exercise.sets &&
    sets.every((set) => set.reps >= target);
  return { last, next: isReady ? Math.round((weight + stepFor(weight, unit)) * 10) / 10 : null };
};
