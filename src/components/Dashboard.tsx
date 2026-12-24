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
import { ArrowRight, CheckCircle2, ChevronRight, Flame, Footprints, Moon, Plus, Repeat, Zap } from 'lucide-react';
import { getTodayDayName, calculateStreak, getTodayCardioStats } from '@/lib/utils';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import Image from 'next/image';
import { placeholderImages } from '@/lib/placeholder-images.json';
import { useToast } from '@/hooks/use-toast';
import { NumberPickerDialog } from './NumberPickerDialog';
import { ProgressRing } from './ProgressRing';
import { StatTile } from './StatTile';
import { cn } from '@/lib/utils';

export default function Dashboard() {
  const {
    userProfile,
    activePlan,
    completedWorkouts,
    cardioLogEntries,
    bodyWeightEntries,
    addBodyWeightEntry,
  } = useContext(AppContext);
  const { toast } = useToast();
  const today = getTodayDayName();
  const dailyStepGoal = userProfile?.dailyStepGoal || 10000;
  const { steps: todaySteps, didHiit: didHiitToday } = getTodayCardioStats(cardioLogEntries);
  const cardioGoalMet = todaySteps >= dailyStepGoal || didHiitToday;

  const planForToday = activePlan?.weeklyWorkoutPlan.find(
    (p) => p.day.toLowerCase() === today.toLowerCase()
  );
  const isRestDay = !planForToday || planForToday.exercises.length === 0;

  const totalWorkouts = completedWorkouts.length;
  const streak = activePlan
    ? calculateStreak(completedWorkouts, activePlan, cardioLogEntries, dailyStepGoal)
    : 0;

  const isTodayCompleted = completedWorkouts.some(
    (w) =>
      differenceInCalendarDays(new Date(), parseISO(w.date)) === 0 &&
      w.day.toLowerCase() === today.toLowerCase()
  );

  const latestWeightEntry = [...bodyWeightEntries].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )[0];
  const displayUnit = userProfile?.displayWeightUnit || 'kg';
  const latestWeightDisplay = latestWeightEntry
    ? displayUnit === 'lbs'
      ? (latestWeightEntry.weight * 2.20462).toFixed(1)
      : latestWeightEntry.weight.toFixed(1)
    : null;

  const handleLogWeight = async (value: number) => {
    if (value <= 0) return;
    await addBodyWeightEntry(displayUnit === 'lbs' ? value * 0.453592 : value);
    toast({ title: 'Weight logged!' });
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <h1 className="text-3xl font-bold tracking-tighter">
        Welcome back, {userProfile?.name?.split(' ')[0] || 'Fitness Fan'}!
      </h1>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Today's Workout: {today}</CardTitle>
            {activePlan && <CardDescription>From plan: {activePlan.name}</CardDescription>}
          </CardHeader>
          <CardContent>
            {isTodayCompleted ? (
                <div className="flex flex-col items-center justify-center h-full text-center p-8">
                    <CheckCircle2 className="w-16 h-16 text-green-500 mb-4" />
                    <h3 className="text-xl font-semibold">Workout Complete!</h3>
                    <p className="text-muted-foreground mt-2">You crushed it today. Enjoy your recovery!</p>
                </div>
            ) : isRestDay ? (
              <div className="flex items-center gap-4">
                <Moon className="w-10 h-10 text-muted-foreground" />
                <div>
                  <h3 className="font-semibold">Rest Day</h3>
                  <p className="text-sm text-muted-foreground">
                    {planForToday?.notes ||
                      planForToday?.cardio ||
                      'Enjoy your recovery.'}
                  </p>
                </div>
              </div>
            ) : planForToday ? (
              <div>
                <CardDescription>
                  {planForToday.exercises.length} exercises planned.
                </CardDescription>
                <ul className="text-sm text-muted-foreground mt-2 space-y-1 list-disc list-inside">
                  {planForToday.exercises.slice(0, 3).map((ex) => (
                    <li key={ex.name} className="truncate">{ex.name}</li>
                  ))}
                  {planForToday.exercises.length > 3 && <li>...and more</li>}
                </ul>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center p-8">
                 <Image
                    src={placeholderImages[1]?.imageUrl || 'https://picsum.photos/seed/restday/600/400'}
                    alt={placeholderImages[1]?.description || 'Rest day'}
                    data-ai-hint={placeholderImages[1]?.imageHint || "fitness rest"}
                    width={600} height={400}
                    className="rounded-lg object-cover mb-4"
                />
                <h3 className="font-semibold">No Plan Found</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Go to your profile to generate a new workout plan.
                </p>
              </div>
            )}
          </CardContent>
          <CardContent>
             <Button asChild className="w-full" disabled={!planForToday && !isTodayCompleted}>
                <Link href={`/workout/${today}`}>
                    {isTodayCompleted ? 'Review Workout' : isRestDay ? 'View Suggestions' : 'Start Workout'}
                    <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-3 gap-3">
            <StatTile label="Workouts" value={totalWorkouts} icon={<Repeat className="h-4 w-4 shrink-0" />} />
            <StatTile
              label="Day streak"
              value={streak}
              icon={
                <Zap className={cn('h-4 w-4 shrink-0', streak > 0 && 'text-orange-500 dark:text-orange-400')} />
              }
            />
            <NumberPickerDialog
              title={`Log Weight (${displayUnit})`}
              initialValue={latestWeightDisplay ?? ''}
              onSave={handleLogWeight}
              incrementSteps={[0.1, 0.5, 5]}
              trigger={
                <button type="button" aria-label="Log weight" className="rounded-lg">
                  <StatTile
                    label="Weight"
                    value={
                      latestWeightDisplay ? (
                        <>
                          {latestWeightDisplay}{' '}
                          <span className="text-xs font-normal text-muted-foreground">{displayUnit}</span>
                        </>
                      ) : (
                        'Log'
                      )
                    }
                    icon={<Plus className="h-4 w-4 shrink-0 text-primary" />}
                  />
                </button>
              }
            />
          </div>

          <Link href="/cardio" className="block rounded-lg">
            <Card className="flex items-center gap-4 p-4">
              <ProgressRing value={todaySteps} max={dailyStepGoal} size={64} strokeWidth={6}>
                <Footprints className="h-6 w-6 text-accent" />
              </ProgressRing>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  Today&apos;s Cardio
                  {cardioGoalMet && (
                    <span className="flex items-center gap-1 text-green-600 dark:text-green-500">
                      <CheckCircle2 className="h-4 w-4" /> Goal met
                    </span>
                  )}
                </div>
                <div className="font-headline text-xl font-bold">
                  {todaySteps.toLocaleString()}
                  <span className="text-sm font-normal text-muted-foreground">
                    {' '}
                    / {dailyStepGoal.toLocaleString()} steps
                  </span>
                </div>
                {didHiitToday && (
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Flame className="h-4 w-4 text-orange-500 dark:text-orange-400" /> HIIT session done
                  </p>
                )}
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
