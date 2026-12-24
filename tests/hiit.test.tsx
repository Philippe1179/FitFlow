import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import HiitSessionView from '@/components/HiitSessionView';
import { AppContext } from '@/contexts/AppContext';

vi.mock('@/app/actions', () => ({}));
vi.mock('@/firebase', () => ({ initializeFirebase: () => ({}), useAuth: () => null, useFirebase: () => ({}) }));

const addCardioLogEntry = vi.fn();
const timedWorkout = {
  id: 'h',
  name: 'Burner',
  rounds: 2,
  restBetweenRoundsSeconds: 30,
  source: 'manual',
  intervals: [
    { name: 'Jacks', workSeconds: 40, restSeconds: 20 },
    { name: 'Squats', workSeconds: 40, restSeconds: 20 },
  ],
};
const openSession = (workout: object = timedWorkout) => {
  const context = {
    hiitWorkouts: [workout],
    addCardioLogEntry,
  } as unknown as ComponentProps<typeof AppContext.Provider>['value'];
  return render(
    <AppContext.Provider value={context}>
      <HiitSessionView workoutId="h" />
    </AppContext.Provider>
  );
};
const click = (name: string | RegExp) => act(async () => fireEvent.click(screen.getByRole('button', { name })));
const wait = (seconds: number) => act(async () => vi.advanceTimersByTime(seconds * 1000));

beforeEach(() => {
  vi.useFakeTimers();
  addCardioLogEntry.mockClear();
});

it('runs through every segment on time and logs the session once', async () => {
  openSession();
  await click('Start Session');
  expect(screen.getByText('Round 1 of 2 · Work')).toBeTruthy();
  await wait(41);
  expect(screen.getByText('Round 1 of 2 · Rest')).toBeTruthy();
  await wait(60); // 101 s: the break after round 1
  expect(screen.getByText('Round 1 of 2 · Round Break')).toBeTruthy();
  await wait(30);
  expect(screen.getByText('Round 2 of 2 · Work')).toBeTruthy();
  expect(addCardioLogEntry).not.toHaveBeenCalled();
  await wait(100);
  expect(screen.getByText('Session Complete!')).toBeTruthy();
  expect(addCardioLogEntry).toHaveBeenCalledTimes(1);
});

it('stops the clock while paused', async () => {
  openSession();
  await click('Start Session');
  await wait(10);
  expect(screen.getByText('0:30')).toBeTruthy();
  await click('Pause');
  await wait(300);
  expect(screen.getByText('0:30')).toBeTruthy();
  await click('Resume');
  await wait(5);
  expect(screen.getByText('0:25')).toBeTruthy();
});

it('offers to continue after the app was closed', async () => {
  const { unmount } = openSession();
  await click('Start Session');
  await wait(65);
  unmount();
  openSession();
  await click(/Continue Session/);
  expect(screen.getByText('Squats')).toBeTruthy();
  expect(screen.getByText('0:40')).toBeTruthy();
});

const repWorkout = {
  id: 'h',
  name: 'Mixed',
  rounds: 2,
  restBetweenRoundsSeconds: 60,
  source: 'manual',
  intervals: [
    { name: 'Squats', workSeconds: 30, reps: 15, restSeconds: 0 },
    { name: 'Push-ups', workSeconds: 30, reps: 10, restSeconds: 20 },
    { name: 'Plank', workSeconds: 30, restSeconds: 0 },
  ],
};

it('waits for a tap on reps, then runs the rest by itself', async () => {
  openSession(repWorkout);
  await click('Start Session');
  await wait(300);
  expect(screen.getByText('Squats')).toBeTruthy();
  expect(screen.getByText('15')).toBeTruthy();
  await click('Done');
  expect(screen.getByText('Push-ups')).toBeTruthy();
  await wait(120);
  await click('Done');
  expect(screen.getByText('0:20')).toBeTruthy();
  await wait(21);
  expect(screen.getByText('Plank')).toBeTruthy();
  await wait(30);
  expect(screen.getByText('Round 1 of 2 · Round Break')).toBeTruthy();
  await wait(600); // a long time away still stops at the next exercise
  expect(screen.getByText('Round 2 of 2 · Work')).toBeTruthy();
  expect(screen.getByText('Squats')).toBeTruthy();
  await click('Done');
  await click('Done');
  await wait(51);
  expect(screen.getByText('Session Complete!')).toBeTruthy();
  expect(addCardioLogEntry).toHaveBeenCalledTimes(1);
});

it('stays on the same reps after deciding not to finish early', async () => {
  openSession(repWorkout);
  await click('Start Session');
  await click('Done');
  await wait(200);
  await click('Finish Early');
  await click('Keep Going');
  await wait(5);
  expect(screen.getByText('Push-ups')).toBeTruthy();
  await click('Go back to the previous interval');
  expect(screen.getByText('Squats')).toBeTruthy();
});

it('finishes on Done when the last exercise uses reps', async () => {
  openSession({ ...repWorkout, rounds: 1, intervals: repWorkout.intervals.slice(0, 1) });
  await click('Start Session');
  await click('Done');
  expect(screen.getByText('Session Complete!')).toBeTruthy();
  expect(addCardioLogEntry).toHaveBeenCalledTimes(1);
});
