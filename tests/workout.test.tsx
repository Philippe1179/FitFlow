import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import WorkoutDayView from '@/components/WorkoutDayView';
import { AppContext } from '@/contexts/AppContext';
import { LBS, set, workout } from './helpers';

vi.mock('@/app/actions', () => ({}));
vi.mock('@/firebase', () => ({ initializeFirebase: () => ({}), useAuth: () => null, useFirebase: () => ({}) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));

const addCompletedWorkout = vi.fn();
const addPersonalRecord = vi.fn();

const openWorkout = () => {
  const context = {
    activePlan: {
      id: 'plan',
      name: 'Plan',
      weeklyWorkoutPlan: [
        {
          day: 'Monday',
          exercises: [
            { name: 'Bench', sets: 2, reps: '8', weightOrOption: 'barbell' },
            { name: 'Row', sets: 1, reps: '8', weightOrOption: 'barbell' },
          ],
        },
      ],
    },
    completedWorkouts: [
      workout('2026-01-01T12:00:00Z', { Bench: [set(135 * LBS, 8), set(135 * LBS, 8)], Row: [set(100 * LBS, 5)] }),
    ],
    personalRecords: [],
    userProfile: { name: 'Sam', displayWeightUnit: 'lbs' },
    addCompletedWorkout,
    addPersonalRecord,
  } as unknown as ComponentProps<typeof AppContext.Provider>['value'];
  render(
    <AppContext.Provider value={context}>
      <WorkoutDayView day="monday" />
    </AppContext.Provider>
  );
};
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
// Set 1 and 2 of the first exercise, then set 1 of the second.
const tickSet = (index: number) => fireEvent.click(screen.getAllByLabelText(/^\d ?Set \d$/)[index]);

beforeEach(() => {
  vi.useFakeTimers();
  addCompletedWorkout.mockClear();
  addPersonalRecord.mockClear();
});

it('logs a finished workout in kg, with the suggested weight and a new record', () => {
  localStorage.setItem('fitflow-auto-start-rest', 'off');
  openWorkout();
  expect(screen.getByText(/Last time: 135 lbs x 8, 8/)).toBeTruthy();
  click('Use 140 lbs');
  expect(screen.queryByRole('button', { name: 'Use 140 lbs' })).toBeNull();

  tickSet(0);
  tickSet(1);
  tickSet(0); // Bench has folded away, so this is Row's only set.
  expect(screen.getByText('2 of 2 done')).toBeTruthy();
  click('Finish Workout');

  expect(addCompletedWorkout).toHaveBeenCalledTimes(1);
  const [bench, row] = addCompletedWorkout.mock.calls[0][0].exercises;
  expect(bench.exerciseName).toBe('Bench');
  expect(bench.sets).toHaveLength(2);
  expect(bench.sets[0]).toMatchObject({ reps: 8, completed: true });
  expect(bench.sets[0].weight).toBeCloseTo(140 * LBS);
  expect(row.sets[0].weight).toBeCloseTo(100 * LBS);
  expect(addPersonalRecord).toHaveBeenCalledTimes(1);
  expect(screen.getByText('New Personal Record!')).toBeTruthy();
});

it('asks before finishing early, and logs nothing until confirmed', () => {
  localStorage.setItem('fitflow-auto-start-rest', 'off');
  openWorkout();
  tickSet(0);
  click('Finish Workout');
  expect(addCompletedWorkout).not.toHaveBeenCalled();
  click('Finish');
  expect(addCompletedWorkout.mock.calls[0][0].exercises).toHaveLength(1);
});

it('starts a rest after a set, counts down, and ends it', async () => {
  openWorkout();
  await act(async () => tickSet(0));
  expect(screen.getByText('1:00')).toBeTruthy();
  await act(async () => vi.advanceTimersByTime(20_000));
  expect(screen.getByText('0:40')).toBeTruthy();
  await act(async () => vi.advanceTimersByTime(41_000));
  expect(screen.queryByText('Skip Rest')).toBeNull();
});
