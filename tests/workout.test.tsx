import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import WorkoutDayView from '@/components/WorkoutDayView';
import { AppContext } from '@/contexts/AppContext';
import type { CompletedWorkout } from '@/lib/types';
import { LBS, set, workout } from './helpers';

vi.mock('@/app/actions', () => ({}));
vi.mock('@/firebase', () => ({ initializeFirebase: () => ({}), useAuth: () => null, useFirebase: () => ({}) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));

const addCompletedWorkout = vi.fn(async (_workout: CompletedWorkout) => true);
const saveUnfinishedWorkout = vi.fn();
const addPersonalRecord = vi.fn();

const openWorkout = (overrides = {}) => {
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
    unfinishedWorkouts: {},
    saveUnfinishedWorkout,
    ...overrides,
  } as unknown as ComponentProps<typeof AppContext.Provider>['value'];
  return render(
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
  saveUnfinishedWorkout.mockClear();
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

const KEY = 'plan-Monday';
const backup = (savedAt: number, reps: number) => ({
  savedAt,
  exercises: {
    Bench: { sets: [set(185, reps), set(185, reps, false)], notes: '' },
    Row: { sets: [set(100, 5, false)], notes: '' },
  },
});

it('backs up changes to the account, but not a workout that was only opened', async () => {
  localStorage.setItem('fitflow-auto-start-rest', 'off');
  const { unmount } = openWorkout();
  await act(async () => vi.advanceTimersByTime(5000));
  expect(saveUnfinishedWorkout).not.toHaveBeenCalled();

  tickSet(0);
  await act(async () => vi.advanceTimersByTime(5000));
  expect(saveUnfinishedWorkout).toHaveBeenCalledTimes(1);
  expect(saveUnfinishedWorkout.mock.calls[0][0]).toBe(KEY);
  expect(saveUnfinishedWorkout.mock.calls[0][1].exercises.Bench.sets[0].completed).toBe(true);

  // Leaving right after a change still saves it.
  tickSet(1);
  unmount();
  expect(saveUnfinishedWorkout).toHaveBeenCalledTimes(2);
});

it('restores the backup on a new phone, and keeps newer changes on this one', () => {
  localStorage.setItem('fitflow-auto-start-rest', 'off');
  const unfinishedWorkouts = { [KEY]: backup(Date.now() - 1000, 3) };
  const first = openWorkout({ unfinishedWorkouts });
  expect(screen.getAllByRole('button', { name: '185' })).toHaveLength(2);
  tickSet(1);
  first.unmount();
  openWorkout({ unfinishedWorkouts });
  expect(screen.getByText('1 of 2 done')).toBeTruthy();
});

it('ignores a backup of a workout that was finished since', () => {
  openWorkout({ unfinishedWorkouts: { [KEY]: backup(Date.parse('2025-12-31'), 3) } });
  expect(screen.queryByRole('button', { name: '185' })).toBeNull();
});

it('drops the unfinished copies only once the finished workout is saved', async () => {
  localStorage.setItem('fitflow-auto-start-rest', 'off');
  addCompletedWorkout.mockResolvedValueOnce(false);
  const first = openWorkout();
  tickSet(0);
  click('Finish Workout');
  await act(async () => click('Finish'));
  expect(localStorage.getItem(`workout-progress-${KEY}`)).toBeTruthy();
  first.unmount();

  openWorkout();
  click('Finish Workout');
  await act(async () => click('Finish'));
  expect(localStorage.getItem(`workout-progress-${KEY}`)).toBeNull();
  expect(saveUnfinishedWorkout).toHaveBeenLastCalledWith(KEY, null);
});

it('keeps the screen on while the workout is open', async () => {
  const release = vi.fn(async () => {});
  const request = vi.fn(async () => ({ released: false, release }));
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
  request.mockRejectedValueOnce(new Error('NotAllowedError'));
  const { unmount } = openWorkout();
  await act(async () => {});
  await act(async () => fireEvent.click(document.body)); // Refused at first, so a tap tries again.
  await act(async () => fireEvent.click(document.body));
  expect(request).toHaveBeenCalledTimes(2);
  unmount();
  expect(release).toHaveBeenCalledTimes(1);
  delete (navigator as { wakeLock?: unknown }).wakeLock;
});

it('shows warm-up sets and the plates for a barbell weight', () => {
  openWorkout();
  fireEvent.click(screen.getByRole('button', { name: /Warm up: 45, 65, 95, 115/ }));
  expect(screen.getByText('25 each side')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: '135' })[0]);
  expect(screen.getByText(/Each side:/).textContent).toBe('Each side: 45');
  click('+2.5');
  expect(screen.getByText("Your plates can't make this weight.")).toBeTruthy();
  click('Use 140');
  expect(screen.getByText(/Each side:/).textContent).toBe('Each side: 45 + 2.5');
});
