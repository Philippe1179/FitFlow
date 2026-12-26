import { differenceInCalendarDays, startOfDay } from 'date-fns';
import type { BodyWeightEntry, GoalWeight } from '@/lib/types';

export type WeightUnit = 'kg' | 'lbs';

const KG_PER_LB = 0.453592;
const LBS_PER_KG = 2.20462;

const AVERAGE_DAYS = 7;
const PACE_DAYS = 28;
/** With fewer weigh-ins than this, daily swings hide the real pace. */
const PACE_MIN_WEIGH_INS = 3;
const PACE_MIN_SPAN_DAYS = 10;
/** Slower than this per week counts as holding steady. */
const STEADY_PACE = { kg: 0.1, lbs: 0.2 };
/** Estimates further out than this aren't worth showing. */
const MAX_WEEKS = 104;

const round = (value: number) => Math.round(value * 10) / 10;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export const toKg = (weight: number, unit: WeightUnit) => (unit === 'lbs' ? weight * KG_PER_LB : weight);
export const fromKg = (kg: number, unit: WeightUnit) => round(unit === 'lbs' ? kg * LBS_PER_KG : kg);

export const formatGoal = (goal: GoalWeight, unit: WeightUnit) => {
  const [min, max] = [fromKg(goal.min, unit), fromKg(goal.max, unit)];
  return min === max ? `${min}` : `${min}–${max}`;
};

type Day = { date: Date; weight: number };

/** One weight per day, oldest first, so weighing in twice doesn't count double. */
const toDays = (entries: BodyWeightEntry[], unit: WeightUnit): Day[] => {
  const byDay = new Map<number, number[]>();
  entries.forEach((entry) => {
    const day = startOfDay(new Date(entry.date)).getTime();
    const weight = unit === 'lbs' ? entry.weight * LBS_PER_KG : entry.weight;
    byDay.set(day, [...(byDay.get(day) ?? []), weight]);
  });
  return [...byDay]
    .sort(([a], [b]) => a - b)
    .map(([day, weights]) => ({ date: new Date(day), weight: mean(weights) }));
};

/** The days in the `length` days that end on `end`. */
const lastDays = (days: Day[], end: Date, length: number) =>
  days.filter(({ date }) => {
    const ago = differenceInCalendarDays(end, date);
    return ago >= 0 && ago < length;
  });

const averageOn = (days: Day[], end: Date) => {
  const recent = lastDays(days, end, AVERAGE_DAYS);
  return recent.length > 0 ? round(mean(recent.map(({ weight }) => weight))) : null;
};

/** Change per week: the slope of the straight line that best fits the last four weeks. */
const getPace = (days: Day[], now: Date) => {
  const points = lastDays(days, now, PACE_DAYS).map(({ date, weight }) => ({
    x: -differenceInCalendarDays(now, date),
    y: weight,
  }));
  if (points.length < PACE_MIN_WEIGH_INS) return null;
  if (points[points.length - 1].x - points[0].x < PACE_MIN_SPAN_DAYS) return null;

  const meanX = mean(points.map(({ x }) => x));
  const meanY = mean(points.map(({ y }) => y));
  const slope =
    points.reduce((sum, { x, y }) => sum + (x - meanX) * (y - meanY), 0) /
    points.reduce((sum, { x }) => sum + (x - meanX) ** 2, 0);
  return round(slope * 7);
};

/** For the chart: each day's weight, with the average of the week up to that day. */
export const getWeightChart = (entries: BodyWeightEntry[], unit: WeightUnit) => {
  const days = toDays(entries, unit);
  return days.map(({ date, weight }) => ({
    time: date.getTime(),
    weight: round(weight),
    average: averageOn(days, date),
  }));
};

/** The average of the last 7 days and the weekly pace, both null until there are enough weigh-ins. */
export const getWeightTrend = (entries: BodyWeightEntry[], unit: WeightUnit, now = new Date()) => {
  const days = toDays(entries, unit);
  return { average: averageOn(days, now), pace: getPace(days, now) };
};

/** One or two sentences on where the average stands against the goal. */
export const describeGoalProgress = (
  { average, pace }: ReturnType<typeof getWeightTrend>,
  goal: GoalWeight,
  unit: WeightUnit
) => {
  if (average === null) return 'Log a weigh-in to see how far you are from your goal.';

  const [min, max] = [fromKg(goal.min, unit), fromKg(goal.max, unit)];
  if (average >= min && average <= max) {
    return min === max ? "You're at your goal weight." : "You're in your goal range.";
  }

  // The near end of the range is the one to reach first.
  const target = average > max ? max : min;
  const distance = round(Math.abs(target - average));
  const toGo = `${distance} ${unit} to go.`;
  if (pace === null) return `${toGo} Your pace shows after about 10 days of weigh-ins.`;
  if (Math.abs(pace) < STEADY_PACE[unit]) return `${toGo} Your weight is holding steady.`;
  if (pace > 0 !== target > average) return `${toGo} You're moving away from your goal right now.`;

  const weeks = Math.max(1, Math.round(distance / Math.abs(pace)));
  if (weeks > MAX_WEEKS) return toGo;
  return `${toGo} At this pace, you'd reach ${target} ${unit} in about ${weeks} ${weeks === 1 ? 'week' : 'weeks'}.`;
};
