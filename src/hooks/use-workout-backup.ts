import { useCallback, useContext, useEffect, useRef } from 'react';
import { AppContext } from '@/contexts/AppContext';
import type { UnfinishedWorkout } from '@/lib/types';

const DELAY_MS = 1500;

/** Backs up the workout in progress to the account, shortly after the last change or when the app is hidden. */
export const useWorkoutBackup = () => {
  const { saveUnfinishedWorkout } = useContext(AppContext);
  const waitingRef = useRef<{ key: string; workout: UnfinishedWorkout } | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const cancelBackup = useCallback(() => {
    clearTimeout(timeoutRef.current);
    waitingRef.current = null;
  }, []);

  const backUpNow = useCallback(() => {
    const waiting = waitingRef.current;
    cancelBackup();
    if (waiting) saveUnfinishedWorkout(waiting.key, waiting.workout);
  }, [cancelBackup, saveUnfinishedWorkout]);

  const queueBackup = useCallback(
    (key: string, workout: UnfinishedWorkout) => {
      clearTimeout(timeoutRef.current);
      waitingRef.current = { key, workout };
      timeoutRef.current = setTimeout(backUpNow, DELAY_MS);
    },
    [backUpNow]
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') backUpNow();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      backUpNow();
    };
  }, [backUpNow]);

  return { queueBackup, cancelBackup };
};
