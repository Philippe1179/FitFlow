import type { UnfinishedWorkout } from '@/lib/types';

/** Names a workout in progress, on this device and in the account. */
export const unfinishedWorkoutKey = (planId: string | undefined, day: string) => `${planId}-${day}`;

const exercisesKey = (key: string) => `workout-progress-${key}`;
const savedAtKey = (key: string) => `workout-saved-at-${key}`;

export const readLocalWorkout = (key: string): UnfinishedWorkout | null => {
  try {
    const exercises = localStorage.getItem(exercisesKey(key));
    // Workouts saved before backups existed have no time.
    return exercises ? { exercises: JSON.parse(exercises), savedAt: Number(localStorage.getItem(savedAtKey(key))) } : null;
  } catch (e) {
    console.error('Failed to read the unfinished workout on this device.', e);
    return null;
  }
};

export const writeLocalWorkout = (key: string, { exercises, savedAt }: UnfinishedWorkout) => {
  try {
    localStorage.setItem(exercisesKey(key), JSON.stringify(exercises));
    localStorage.setItem(savedAtKey(key), String(savedAt));
  } catch (e) {
    console.error('Failed to save the unfinished workout on this device.', e);
  }
};

export const clearLocalWorkout = (key: string) => {
  try {
    localStorage.removeItem(exercisesKey(key));
    localStorage.removeItem(savedAtKey(key));
  } catch {
    // Storage can be blocked; then nothing was saved either.
  }
};

/**
 * Picks the newer of the copies on this device and in the account. Skips a copy
 * that no longer matches the plan, or that was finished since, maybe on another device.
 */
export const pickUnfinishedWorkout = (
  local: UnfinishedWorkout | null,
  backup: UnfinishedWorkout | null,
  exerciseNames: string[],
  lastFinishedAt: number
): UnfinishedWorkout | null => {
  const isUsable = (copy: UnfinishedWorkout | null): copy is UnfinishedWorkout => {
    if (!copy || (copy.savedAt && copy.savedAt <= lastFinishedAt)) return false;
    const names = Object.keys(copy.exercises);
    return names.length === exerciseNames.length && exerciseNames.every((name) => names.includes(name));
  };
  const usableLocal = isUsable(local) ? local : null;
  if (isUsable(backup) && backup.savedAt > (usableLocal?.savedAt ?? 0)) return backup;
  return usableLocal;
};
