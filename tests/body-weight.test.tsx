import { fireEvent, render, screen } from '@testing-library/react';
import { subDays } from 'date-fns';
import { expect, it, vi } from 'vitest';
import { BodyWeightCard } from '@/components/BodyWeightCard';
import { AppContext } from '@/contexts/AppContext';
import { describeGoalProgress, formatGoal, getWeightChart, getWeightTrend, toKg } from '@/lib/body-weight';
import { LBS } from './helpers';

const now = new Date(2026, 11, 26, 9);
const weighIn = (daysAgo: number, lbs: number) => ({
  id: `${daysAgo}-${lbs}`,
  weight: lbs * LBS,
  date: subDays(now, daysAgo).toISOString(),
});
const goal = { min: 175 * LBS, max: 180 * LBS };
const describeAt = (average: number | null, pace: number | null) => describeGoalProgress({ average, pace }, goal, 'lbs');

it('averages the last 7 days, counting each day once', () => {
  const entries = [weighIn(7, 250), weighIn(6, 192), weighIn(1, 190), weighIn(0, 187), weighIn(0, 189)];
  expect(getWeightTrend(entries, 'lbs', now).average).toBe(190);
  expect(getWeightTrend([weighIn(7, 192)], 'lbs', now).average).toBeNull();
});

it('works out the pace from the last four weeks', () => {
  const losing = [weighIn(40, 230), ...[21, 14, 7, 0].map((ago) => weighIn(ago, 188 + ago / 7))];
  expect(getWeightTrend(losing, 'lbs', now).pace).toBe(-1);
  expect(getWeightTrend(losing, 'kg', now).pace).toBe(-0.5);
});

it('gives no pace until there are enough weigh-ins', () => {
  expect(getWeightTrend([], 'lbs', now)).toEqual({ average: null, pace: null });
  expect(getWeightTrend([weighIn(14, 192), weighIn(0, 190)], 'lbs', now).pace).toBeNull();
  expect(getWeightTrend([4, 2, 0].map((ago) => weighIn(ago, 190 + ago)), 'lbs', now).pace).toBeNull();
});

it('charts one point per day with its running average', () => {
  const chart = getWeightChart([weighIn(10, 194), weighIn(1, 192), weighIn(0, 190)], 'lbs');
  expect(chart.map(({ weight, average }) => [weight, average])).toEqual([[194, 194], [192, 192], [190, 191]]);
});

it('describes how far the goal is, from either side', () => {
  expect(describeAt(190, -1)).toBe("10 lbs to go. At this pace, you'd reach 180 lbs in about 10 weeks.");
  expect(describeAt(170, 1)).toBe("5 lbs to go. At this pace, you'd reach 175 lbs in about 5 weeks.");
  expect(describeAt(180.1, -1)).toContain('about 1 week.');
  expect(describeAt(190, 1)).toContain('moving away');
  expect(describeAt(170, -1)).toContain('moving away');
  expect(describeAt(190, 0.1)).toContain('holding steady');
  expect(describeAt(190, null)).toContain('after about 10 days');
  expect(describeAt(null, null)).toContain('Log a weigh-in');
  expect(describeAt(180, -1)).toBe("You're in your goal range.");
  expect(describeAt(175, -1)).toBe("You're in your goal range.");
});

const profile = { displayWeightUnit: 'lbs', activePlanId: 'p' } as any;
const show = (goalWeight?: typeof goal) => {
  const setUserProfile = vi.fn();
  render(
    <AppContext.Provider value={{ userProfile: { ...profile, goalWeight }, setUserProfile, bodyWeightEntries: [] } as any}>
      <BodyWeightCard />
    </AppContext.Provider>
  );
  fireEvent.click(screen.getByRole('button', { name: /goal weight/ }));
  return setUserProfile;
};
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

it('saves a goal range in kg, whichever end is typed first', () => {
  const save = show();
  fill(/^From/, '180');
  fill(/^To/, '175');
  fireEvent.click(screen.getByText('Save goal'));
  const saved = save.mock.calls[0][0];
  expect(saved).toEqual({ ...profile, goalWeight: { min: toKg(175, 'lbs'), max: toKg(180, 'lbs') } });
  expect(formatGoal(saved.goalWeight, 'lbs')).toBe('175–180');
});

it('takes a single weight, and removes a goal', () => {
  const save = show(goal);
  expect((screen.getByLabelText(/^From/) as HTMLInputElement).value).toBe('175');
  fill(/^To/, '');
  fireEvent.click(screen.getByText('Save goal'));
  expect(formatGoal(save.mock.calls[0][0].goalWeight, 'lbs')).toBe('175');
  fireEvent.click(screen.getByRole('button', { name: /goal weight/ }));
  fireEvent.click(screen.getByText('Remove goal'));
  expect(save.mock.calls[1][0].goalWeight).toBeNull();
});
