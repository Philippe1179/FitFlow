import type { GenerateWorkoutPlanOutput } from '@/ai/flows/generate-personalized-workout-plan';

/** A range to aim for, in kg. Both ends are the same when the goal is a single weight. */
export type GoalWeight = { min: number; max: number };

export type UserProfile = {
  id?: string; // UID from Firebase Auth
  name: string;
  age: number;
  weight: number; // always in kg
  height: number; // always in cm
  displayWeightUnit: 'kg' | 'lbs';
  displayHeightUnit: 'cm' | 'ft';
  fitnessGoals: string;
  availableEquipment: string;
  preferredWorkoutDays: string;
  skillLevel: 'beginner' | 'intermediate' | 'advanced';
  plateSetups?: { kg?: PlateSetup; lbs?: PlateSetup };
  existingPlan?: string;
  activePlanId?: string;
  dailyStepGoal?: number;
  goalWeight?: GoalWeight | null; // null once removed, because saving merges and would keep a missing field
};

/** What the user can load on a bar, in one unit. */
export type PlateSetup = {
  bar: number;
  pairs: Record<string, number>; // plate size to how many pairs they own
};

export type WorkoutPlan = GenerateWorkoutPlanOutput & {
  id?: string;
  name: string;
};
export type WorkoutDayPlan = WorkoutPlan['weeklyWorkoutPlan'][number];
export type Exercise = WorkoutDayPlan['exercises'][number];

export interface ExerciseLog {
  exerciseName: string;
  sets: {
    reps: number | string;
    weight: number | string;
    completed: boolean;
  }[];
  notes?: string;
}

/** A workout that was started but not finished yet. */
export type UnfinishedWorkout = {
  exercises: {
    [exerciseName: string]: {
      sets: { reps: string | number; weight: string | number; completed: boolean }[]; // weight in the display unit
      notes: string;
    };
  };
  savedAt: number; // when it last changed, in ms
};

export interface CompletedWorkout {
  id?: string; // Firestore document ID
  date: string; // ISO string
  day: string;
  exercises: ExerciseLog[];
  weightUnitStored?: 'kg';
}

export type BodyWeightEntry = {
  id: string;
  weight: number; // stored in kg
  date: string; // ISO string
};

export type PersonalRecord = {
  id: string;
  exerciseName: string;
  weight: number; // Stored in kg
  reps: number;
  date: string; // ISO string
};

export type CardioLogEntry = {
  id: string;
  date: string; // ISO string
  type: 'steps' | 'hiit';
  steps?: number; // present when type === 'steps'
  hiitWorkoutName?: string; // present when type === 'hiit'
};

export type HiitInterval = {
  name: string;
  workSeconds: number;
  reps?: number; // when set, the exercise is done for reps and workSeconds is ignored
  restSeconds: number;
};

export type HiitWorkout = {
  id?: string;
  name: string;
  rounds: number;
  intervals: HiitInterval[]; // one circuit "lap", repeated `rounds` times
  restBetweenRoundsSeconds?: number; // rest after finishing a full round, before the next one starts
  source: 'ai' | 'manual';
};
