'use client';
import { deleteField, doc, FieldPath, getDoc, updateDoc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import type { UnfinishedWorkout } from '@/lib/types';

const { firestore } = initializeFirebase();

// Kept in a field of the user's own document, which firestore.rules already lets them write.
const FIELD = 'unfinishedWorkouts';
const getUserRef = (userId: string) => doc(firestore, 'users', userId);

export const getUnfinishedWorkouts = async (userId: string): Promise<Record<string, UnfinishedWorkout>> => {
  try {
    return (await getDoc(getUserRef(userId))).data()?.[FIELD] ?? {};
  } catch (error) {
    // Only a backup, so the app should still open without it.
    console.error('Error getting unfinished workouts:', error);
    return {};
  }
};

/** Replaces the backup of one workout, or removes it when `workout` is null. */
export const saveUnfinishedWorkout = async (userId: string, key: string, workout: UnfinishedWorkout | null) => {
  try {
    await updateDoc(getUserRef(userId), new FieldPath(FIELD, key), workout ?? deleteField());
  } catch (error) {
    // The copy on this device is still there.
    console.error('Error backing up unfinished workout:', error);
  }
};
