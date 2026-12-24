'use client';

import { useContext } from 'react';
import { AppContext } from '@/contexts/AppContext';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import { Button } from './ui/button';
import Link from 'next/link';
import { ArrowRight, CalendarDays, CheckCircle2, ChevronRight, Dumbbell, Library, Moon } from 'lucide-react';
import type { WorkoutDayPlan } from '@/lib/types';
import { cn, getTodayDayName } from '@/lib/utils';
import Image from 'next/image';
import { placeholderImages } from '@/lib/placeholder-images.json';
import { startOfWeek, endOfWeek, isWithinInterval, parseISO } from 'date-fns';

const countExercises = ({ exercises }: WorkoutDayPlan) =>
  `${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'}`;

export default function WeeklyPlan() {
  const { activePlan, completedWorkouts } = useContext(AppContext);
  const today = getTodayDayName();

  const todayDate = new Date();
  const startOfCurrentWeek = startOfWeek(todayDate);
  const endOfCurrentWeek = endOfWeek(todayDate);

  const completedDaysThisWeek = new Set(
    completedWorkouts
      .filter((workout) => {
        const workoutDate = parseISO(workout.date);
        return isWithinInterval(workoutDate, {
          start: startOfCurrentWeek,
          end: endOfCurrentWeek,
        });
      })
      .map((workout) => workout.day)
  );

  if (!activePlan || activePlan.weeklyWorkoutPlan.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-4 text-center">
        <Card className="max-w-md w-full">
          <CardHeader>
            <Image
              src={
                placeholderImages[1]?.imageUrl ||
                'https://picsum.photos/seed/restday/600/400'
              }
              alt={placeholderImages[1]?.description || 'Rest day'}
              data-ai-hint={placeholderImages[1]?.imageHint || 'fitness rest'}
              width={600}
              height={400}
              className="rounded-t-lg object-cover"
            />
          </CardHeader>
          <CardContent>
            <CardTitle className="text-2xl font-bold">No Active Plan</CardTitle>
            <CardDescription className="mt-2">
              You don't have an active workout plan. Go to your profile to generate one or manage your plans.
            </CardDescription>
            <Button asChild className="mt-4">
              <Link href="/onboarding">Create a Plan</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const allDays = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];

  const findPlan = (day: string) =>
    activePlan.weeklyWorkoutPlan.find((p) => p.day.toLowerCase() === day.toLowerCase());
  const planForToday = findPlan(today);
  const isTodayRest = !planForToday?.exercises.length;
  const isTodayCompleted = completedDaysThisWeek.has(today);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-2 md:space-y-0">
        <div>
          <h1 className="text-3xl font-bold tracking-tighter flex items-center">
            <CalendarDays className="mr-2 text-primary" />
            Your Weekly Plan
          </h1>
          <p className="text-muted-foreground">
            Currently active plan: <span className="font-semibold text-primary">{activePlan.name}</span>
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="self-start md:hidden">
          <Link href="/plans">
            <Library className="mr-2 h-4 w-4" />
            Manage Plans
          </Link>
        </Button>
      </div>

      <Card className="border-primary ring-1 ring-primary">
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <CardTitle>{today}</CardTitle>
            <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded-full">
              TODAY
            </span>
          </div>
          <CardDescription>
            {isTodayRest
              ? `Rest day. ${planForToday?.notes || planForToday?.cardio || 'Enjoy your recovery.'}`
              : isTodayCompleted
              ? 'Workout complete. Nice work!'
              : `${countExercises(planForToday)} planned`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isTodayRest && (
            <ul className="space-y-2 text-sm">
              {planForToday.exercises.map((ex) => (
                <li key={ex.name} className="flex justify-between gap-4">
                  <span className="min-w-0 truncate">{ex.name}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {ex.sets} x {ex.reps}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {planForToday && (
            <Button asChild size="lg" className="w-full">
              <Link href={`/workout/${today}`}>
                {isTodayRest ? 'View Suggestions' : isTodayCompleted ? 'Review Workout' : 'Start Workout'}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Rest of the week</h2>
        <Card className="divide-y overflow-hidden">
          {allDays
            .filter((day) => day !== today)
            .map((day) => {
              const plan = findPlan(day);
              const isRestDay = !plan?.exercises.length;
              const isCompleted = completedDaysThisWeek.has(day);
              const Icon = isCompleted ? CheckCircle2 : isRestDay ? Moon : Dumbbell;
              const row = (
                <>
                  <Icon
                    className={cn(
                      'h-5 w-5 shrink-0',
                      isCompleted ? 'text-green-600 dark:text-green-500' : 'text-muted-foreground'
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="font-medium">{day}</span>
                      <span className="shrink-0 text-sm text-muted-foreground">
                        {isCompleted && <span className="sr-only">Completed, </span>}
                        {isRestDay ? 'Rest day' : countExercises(plan)}
                      </span>
                    </span>
                    {!isRestDay && (
                      <span className="block truncate text-sm text-muted-foreground">
                        {plan.exercises.map((ex) => ex.name).join(', ')}
                      </span>
                    )}
                  </span>
                </>
              );
              return plan ? (
                <Link
                  key={day}
                  href={`/workout/${day}`}
                  className="flex min-h-14 items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  {row}
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              ) : (
                <div key={day} className="flex min-h-14 items-center gap-4 py-3 pl-4 pr-12">
                  {row}
                </div>
              );
            })}
        </Card>
      </div>
    </div>
  );
}
