'use client';

import {
  createContext,
  useState,
  useEffect,
  type ReactNode,
  useCallback,
} from 'react';
import type {
  UserProfile,
  WorkoutPlan,
  CompletedWorkout,
  PersonalRecord,
  BodyWeightEntry,
  CardioLogEntry,
  HiitWorkout,
  UnfinishedWorkout,
} from '@/lib/types';
import { useFirebase } from '@/firebase';
import {
  deleteUserProfile,
  getUserProfile,
  saveUserProfile,
} from '@/firebase/firestore/user-profile';
import {
  clearWorkoutPlans,
  deleteWorkoutPlan as fbDeleteWorkoutPlan,
  getWorkoutPlans,
  saveWorkoutPlan,
} from '@/firebase/firestore/workout-plan';
import {
  addCompletedWorkout as fbAddCompletedWorkout,
  clearCompletedWorkouts,
  deleteCompletedWorkout as fbDeleteCompletedWorkout,
  getCompletedWorkouts,
} from '@/firebase/firestore/completed-workouts';
import {
  addPersonalRecord as fbAddPersonalRecord,
  deletePersonalRecord as fbDeletePersonalRecord,
  getPersonalRecords,
  clearPersonalRecords,
} from '@/firebase/firestore/personal-records';
import {
  addBodyWeightEntry as fbAddBodyWeightEntry,
  deleteBodyWeightEntry as fbDeleteBodyWeightEntry,
  getBodyWeightEntries,
  clearBodyWeightEntries,
} from '@/firebase/firestore/body-weight';
import {
  addCardioLogEntry as fbAddCardioLogEntry,
  deleteCardioLogEntry as fbDeleteCardioLogEntry,
  getCardioLogEntries,
  clearCardioLogEntries,
} from '@/firebase/firestore/cardio-log';
import {
  saveHiitWorkout as fbSaveHiitWorkout,
  deleteHiitWorkout as fbDeleteHiitWorkout,
  getHiitWorkouts,
  clearHiitWorkouts,
} from '@/firebase/firestore/hiit-workouts';
import {
  getUnfinishedWorkouts,
  saveUnfinishedWorkout as fbSaveUnfinishedWorkout,
} from '@/firebase/firestore/unfinished-workouts';
import { useToast } from '@/hooks/use-toast';

interface AppContextType {
  userProfile: UserProfile | null;
  setUserProfile: (profile: UserProfile | null) => void;
  activePlan: WorkoutPlan | null;
  allPlans: WorkoutPlan[];
  savePlan: (plan: WorkoutPlan) => Promise<WorkoutPlan | undefined>;
  deletePlan: (planId: string) => Promise<void>;
  setActivePlan: (planId: string) => Promise<void>;
  addNewPlan: (
    planData: Omit<WorkoutPlan, 'id' | 'name'>,
    name: string,
    setActive?: boolean
  ) => Promise<WorkoutPlan | undefined>;
  completedWorkouts: CompletedWorkout[];
  /** Resolves once the workout is in the account, to whether it was saved. */
  addCompletedWorkout: (workout: CompletedWorkout) => Promise<boolean>;
  deleteCompletedWorkout: (workoutId: string) => Promise<void>;
  personalRecords: PersonalRecord[];
  addPersonalRecord: (
    record: Omit<PersonalRecord, 'id' | 'date'>
  ) => Promise<void>;
  deletePersonalRecord: (recordId: string) => Promise<void>;
  bodyWeightEntries: BodyWeightEntry[];
  addBodyWeightEntry: (weightKg: number) => Promise<void>;
  deleteBodyWeightEntry: (entryId: string) => Promise<void>;
  cardioLogEntries: CardioLogEntry[];
  addCardioLogEntry: (
    entry: Omit<CardioLogEntry, 'id' | 'date'>
  ) => Promise<void>;
  deleteCardioLogEntry: (entryId: string) => Promise<void>;
  hiitWorkouts: HiitWorkout[];
  saveHiitWorkout: (workout: HiitWorkout) => Promise<HiitWorkout | undefined>;
  deleteHiitWorkout: (workoutId: string) => Promise<void>;
  /** Backups from the account, as they were when the app loaded, plus changes made since. */
  unfinishedWorkouts: Record<string, UnfinishedWorkout>;
  saveUnfinishedWorkout: (key: string, workout: UnfinishedWorkout | null) => void;
  isLoading: boolean;
  clearAllData: () => Promise<void>;
}

export const AppContext = createContext<AppContextType>({
  userProfile: null,
  setUserProfile: () => {},
  activePlan: null,
  allPlans: [],
  savePlan: async () => undefined,
  deletePlan: async () => {},
  setActivePlan: async () => {},
  addNewPlan: async () => undefined,
  completedWorkouts: [],
  addCompletedWorkout: async () => false,
  deleteCompletedWorkout: async () => {},
  personalRecords: [],
  addPersonalRecord: async () => {},
  deletePersonalRecord: async () => {},
  bodyWeightEntries: [],
  addBodyWeightEntry: async () => {},
  deleteBodyWeightEntry: async () => {},
  cardioLogEntries: [],
  addCardioLogEntry: async () => {},
  deleteCardioLogEntry: async () => {},
  hiitWorkouts: [],
  saveHiitWorkout: async () => undefined,
  deleteHiitWorkout: async () => {},
  unfinishedWorkouts: {},
  saveUnfinishedWorkout: () => {},
  isLoading: true,
  clearAllData: async () => {},
});

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const { user, loading: userLoading, areServicesAvailable } = useFirebase();
  const [userProfile, setUserProfileState] = useState<UserProfile | null>(null);
  const [activePlan, setActivePlanState] = useState<WorkoutPlan | null>(null);
  const [allPlans, setAllPlansState] = useState<WorkoutPlan[]>([]);
  const [completedWorkouts, setCompletedWorkouts] = useState<
    CompletedWorkout[]
  >([]);
  const [personalRecords, setPersonalRecords] = useState<PersonalRecord[]>([]);
  const [bodyWeightEntries, setBodyWeightEntries] = useState<BodyWeightEntry[]>([]);
  const [cardioLogEntries, setCardioLogEntries] = useState<CardioLogEntry[]>([]);
  const [hiitWorkouts, setHiitWorkouts] = useState<HiitWorkout[]>([]);
  const [unfinishedWorkouts, setUnfinishedWorkouts] = useState<Record<string, UnfinishedWorkout>>({});
  const [isLoading, setIsLoading] = useState(true);
  // Whose data is loaded: a user id, null when signed out, undefined before the first load.
  const [loadedUserId, setLoadedUserId] = useState<string | null>();
  const { toast } = useToast();

  useEffect(() => {
    let isStale = false;
    const loadData = async () => {
      if (user && areServicesAvailable) {
        setIsLoading(true);
        try {
          const [profile, plans, completed, records, weightEntries, cardioEntries, hiitWorkoutTemplates, unfinished] = await Promise.all([
            getUserProfile(user.uid),
            getWorkoutPlans(user.uid),
            getCompletedWorkouts(user.uid),
            getPersonalRecords(user.uid),
            getBodyWeightEntries(user.uid),
            getCardioLogEntries(user.uid),
            getHiitWorkouts(user.uid),
            getUnfinishedWorkouts(user.uid),
          ]);
          if (isStale) return;
          setUserProfileState(profile);
          setAllPlansState(plans);
          if (profile?.activePlanId) {
            const active = plans.find((p) => p.id === profile.activePlanId);
            setActivePlanState(active || plans[0] || null);
          } else if (plans.length > 0) {
            setActivePlanState(plans[0]);
          } else {
            setActivePlanState(null);
          }
          setCompletedWorkouts(completed);
          setPersonalRecords(records);
          setBodyWeightEntries(weightEntries);
          setCardioLogEntries(cardioEntries);
          setHiitWorkouts(hiitWorkoutTemplates);
          setUnfinishedWorkouts(unfinished);
        } catch (error) {
          console.error('Failed to load data from Firestore', error);
        } finally {
          if (!isStale) {
            setLoadedUserId(user.uid);
            setIsLoading(false);
          }
        }
      } else if (!userLoading && areServicesAvailable) {
        setUserProfileState(null);
        setActivePlanState(null);
        setAllPlansState([]);
        setCompletedWorkouts([]);
        setPersonalRecords([]);
        setBodyWeightEntries([]);
        setCardioLogEntries([]);
        setHiitWorkouts([]);
        setUnfinishedWorkouts({});
        setLoadedUserId(null);
        setIsLoading(false);
      }
    };
    loadData();
    return () => {
      isStale = true;
    };
  }, [user, userLoading, areServicesAvailable]);

  const setUserProfile = useCallback(
    (profile: UserProfile | null) => {
      setUserProfileState(profile);
      if (user && profile) {
        saveUserProfile(user.uid, profile);
      }
    },
    [user]
  );

  const setActivePlan = useCallback(
    async (planId: string) => {
      if (!user || !userProfile) return;
      const newActivePlan = allPlans.find((p) => p.id === planId);
      if (newActivePlan) {
        setActivePlanState(newActivePlan);
        // Keep the profile in step, or the next profile save would bring the old plan back.
        setUserProfileState((prev) => prev && { ...prev, activePlanId: planId });
        await saveUserProfile(user.uid, {
          ...userProfile,
          activePlanId: planId,
        });
      }
    },
    [user, userProfile, allPlans]
  );

  const savePlan = useCallback(
    async (plan: WorkoutPlan) => {
      if (!user) return;
      try {
        const savedPlan = await saveWorkoutPlan(user.uid, plan);
        setAllPlansState((prev) => {
          const existing = prev.find((p) => p.id === savedPlan.id);
          if (existing) {
            return prev.map((p) => (p.id === savedPlan.id ? savedPlan : p));
          }
          return [...prev, savedPlan];
        });
        if (activePlan?.id === savedPlan.id) {
          setActivePlanState(savedPlan);
        }
        return savedPlan;
      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Error Saving Plan',
          description: 'Could not save the workout plan. Please try again.',
        });
      }
    },
    [user, activePlan?.id, toast]
  );

  const addNewPlan = useCallback(
    async (
      planData: Omit<WorkoutPlan, 'id' | 'name'>,
      name: string,
      setActive: boolean = false
    ) => {
      if (!user || !userProfile) return;
      const newPlan: Omit<WorkoutPlan, 'id'> = { ...planData, name };
      const savedPlan = await savePlan(newPlan);
      if (savedPlan && (setActive || allPlans.length === 0)) {
        await setActivePlan(savedPlan.id!);
      }
      return savedPlan;
    },
    [user, userProfile, savePlan, allPlans, setActivePlan]
  );

  const deletePlan = useCallback(
    async (planId: string) => {
      if (!user) return;
      try {
        await fbDeleteWorkoutPlan(user.uid, planId);
        let newActivePlan: WorkoutPlan | null = null;
        const remainingPlans = allPlans.filter((p) => p.id !== planId);
        setAllPlansState(remainingPlans);

        if (activePlan?.id === planId) {
          newActivePlan = remainingPlans[0] || null;
          setActivePlanState(newActivePlan);
          setUserProfileState((prev) => prev && { ...prev, activePlanId: newActivePlan?.id || '' });
          await saveUserProfile(user.uid, {
            ...userProfile!,
            activePlanId: newActivePlan?.id || '',
          });
        }

        toast({
          title: 'Plan Deleted',
          description: 'The workout plan has been successfully deleted.',
        });
      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Error Deleting Plan',
          description: 'Could not delete the workout plan. Please try again.',
        });
      }
    },
    [user, activePlan, allPlans, toast, userProfile]
  );

  const addCompletedWorkout = useCallback(
    async (workout: CompletedWorkout) => {
      if (!user) return false;
      const newWorkout = await fbAddCompletedWorkout(user.uid, workout);
      if (!newWorkout) return false;
      setCompletedWorkouts((prev) => [...prev, newWorkout]);
      return true;
    },
    [user]
  );

  const deleteCompletedWorkout = useCallback(
    async (workoutId: string) => {
      if (user) {
        try {
          await fbDeleteCompletedWorkout(user.uid, workoutId);
          setCompletedWorkouts((prev) =>
            prev.filter((w) => w.id !== workoutId)
          );
          toast({
            title: 'Workout Deleted',
            description:
              'The selected workout has been removed from your history.',
          });
        } catch (e) {
          console.error('Failed to delete workout', e);
          toast({
            variant: 'destructive',
            title: 'Error Deleting Workout',
            description: 'Could not delete the workout. Please try again.',
          });
        }
      }
    },
    [user, toast]
  );

  const addPersonalRecord = useCallback(
    async (record: Omit<PersonalRecord, 'id' | 'date'>) => {
      if (user) {
        const newRecord = await fbAddPersonalRecord(user.uid, record);
        if (newRecord) {
          setPersonalRecords((prev) =>
            [newRecord, ...prev].sort(
              (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
            )
          );
        }
      }
    },
    [user]
  );

  const deletePersonalRecord = useCallback(
    async (recordId: string) => {
      if (user) {
        try {
          await fbDeletePersonalRecord(user.uid, recordId);
          setPersonalRecords((prev) => prev.filter((r) => r.id !== recordId));
        } catch (e) {
          console.error('Failed to delete PR', e);
          toast({
            variant: 'destructive',
            title: 'Error deleting PR',
            description: 'Could not delete personal record. Please try again.',
          });
        }
      }
    },
    [user, toast]
  );

  const addBodyWeightEntry = useCallback(
    async (weightKg: number) => {
      if (user) {
        const entry = await fbAddBodyWeightEntry(user.uid, weightKg);
        if (entry) {
          setBodyWeightEntries((prev) =>
            [...prev, entry].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
          );
        }
      }
    },
    [user]
  );

  const deleteBodyWeightEntry = useCallback(
    async (entryId: string) => {
      if (user) {
        try {
          await fbDeleteBodyWeightEntry(user.uid, entryId);
          setBodyWeightEntries((prev) => prev.filter((e) => e.id !== entryId));
        } catch (e) {
          console.error('Failed to delete body weight entry', e);
          toast({ variant: 'destructive', title: 'Error', description: 'Could not delete entry. Please try again.' });
        }
      }
    },
    [user, toast]
  );

  const addCardioLogEntry = useCallback(
    async (entry: Omit<CardioLogEntry, 'id' | 'date'>) => {
      if (user) {
        const newEntry = await fbAddCardioLogEntry(user.uid, entry);
        if (newEntry) {
          setCardioLogEntries((prev) =>
            [...prev, newEntry].sort(
              (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
            )
          );
        }
      }
    },
    [user]
  );

  const deleteCardioLogEntry = useCallback(
    async (entryId: string) => {
      if (user) {
        try {
          await fbDeleteCardioLogEntry(user.uid, entryId);
          setCardioLogEntries((prev) => prev.filter((e) => e.id !== entryId));
        } catch (e) {
          console.error('Failed to delete cardio log entry', e);
          toast({ variant: 'destructive', title: 'Error', description: 'Could not delete entry. Please try again.' });
        }
      }
    },
    [user, toast]
  );

  const saveHiitWorkout = useCallback(
    async (workout: HiitWorkout) => {
      if (!user) return;
      try {
        const savedWorkout = await fbSaveHiitWorkout(user.uid, workout);
        setHiitWorkouts((prev) => {
          const existing = prev.find((w) => w.id === savedWorkout.id);
          if (existing) {
            return prev.map((w) => (w.id === savedWorkout.id ? savedWorkout : w));
          }
          return [...prev, savedWorkout];
        });
        return savedWorkout;
      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Error Saving HIIT Workout',
          description: 'Could not save the HIIT workout. Please try again.',
        });
      }
    },
    [user, toast]
  );

  const deleteHiitWorkout = useCallback(
    async (workoutId: string) => {
      if (user) {
        try {
          await fbDeleteHiitWorkout(user.uid, workoutId);
          setHiitWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
        } catch (e) {
          console.error('Failed to delete HIIT workout', e);
          toast({
            variant: 'destructive',
            title: 'Error Deleting HIIT Workout',
            description: 'Could not delete the HIIT workout. Please try again.',
          });
        }
      }
    },
    [user, toast]
  );

  const saveUnfinishedWorkout = useCallback(
    (key: string, workout: UnfinishedWorkout | null) => {
      if (!user) return;
      setUnfinishedWorkouts(({ [key]: _, ...others }) => (workout ? { ...others, [key]: workout } : others));
      fbSaveUnfinishedWorkout(user.uid, key, workout);
    },
    [user]
  );

  const clearAllData = useCallback(async () => {
    if (user) {
      setIsLoading(true);
      try {
        await Promise.all([
          deleteUserProfile(user.uid),
          clearWorkoutPlans(user.uid),
          clearCompletedWorkouts(user.uid),
          clearPersonalRecords(user.uid),
          clearBodyWeightEntries(user.uid),
          clearCardioLogEntries(user.uid),
          clearHiitWorkouts(user.uid),
        ]);
        setUserProfileState(null);
        setActivePlanState(null);
        setAllPlansState([]);
        setCompletedWorkouts([]);
        setPersonalRecords([]);
        setBodyWeightEntries([]);
        setCardioLogEntries([]);
        setHiitWorkouts([]);
        setUnfinishedWorkouts({});
      } catch (error) {
        console.error('Failed to clear data', error);
      } finally {
        setIsLoading(false);
      }
    }
  }, [user]);

  return (
    <AppContext.Provider
      value={{
        userProfile,
        setUserProfile,
        activePlan: activePlan,
        allPlans,
        savePlan,
        deletePlan,
        setActivePlan,
        addNewPlan,
        completedWorkouts,
        addCompletedWorkout,
        deleteCompletedWorkout,
        personalRecords,
        addPersonalRecord,
        deletePersonalRecord,
        bodyWeightEntries,
        addBodyWeightEntry,
        deleteBodyWeightEntry,
        cardioLogEntries,
        addCardioLogEntry,
        deleteCardioLogEntry,
        hiitWorkouts,
        saveHiitWorkout,
        deleteHiitWorkout,
        unfinishedWorkouts,
        saveUnfinishedWorkout,
        // On the render where the user first appears, their data hasn't started loading yet.
        // Without the last check, pages would see no profile and send them to onboarding.
        isLoading:
          isLoading || userLoading || !areServicesAvailable || loadedUserId !== (user?.uid ?? null),
        clearAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
