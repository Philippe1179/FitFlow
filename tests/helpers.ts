import type { CompletedWorkout } from '@/lib/types';

export const LBS = 0.453592;

export const set = (weight: number | string, reps: number | string, completed = true) => ({ weight, reps, completed });

export const workout = (
  date: string,
  exercises: Record<string, ReturnType<typeof set>[]>,
  day = 'Monday'
): CompletedWorkout => ({
  date,
  day,
  exercises: Object.entries(exercises).map(([exerciseName, sets]) => ({ exerciseName, sets })),
});
