'use client';
import { useContext, useMemo, useState, useTransition, type ReactNode } from 'react';
import { format } from 'date-fns';
import { Pencil, Plus, Scale } from 'lucide-react';
import { ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AppContext } from '@/contexts/AppContext';
import { useToast } from '@/hooks/use-toast';
import { describeGoalProgress, formatGoal, fromKg, getWeightChart, getWeightTrend, toKg } from '@/lib/body-weight';
import { cn } from '@/lib/utils';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { GoalWeightDialog } from './GoalWeightDialog';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';

function Figure({ label, value, unit }: { label: ReactNode; value: string; unit?: string }) {
  return (
    <>
      <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">{label}</span>
      <span
        className={cn(
          'mt-1 flex h-6 items-center whitespace-nowrap font-headline text-lg font-bold',
          value.length > 7 && 'text-sm tracking-tighter'
        )}
      >
        {value}
      </span>
      <span className="block text-xs text-muted-foreground">{unit ?? '\u00a0'}</span>
    </>
  );
}

/** Evenly spaced round numbers that cover every weight. */
const getTicks = (weights: number[]) => {
  if (weights.length === 0) return [0];
  const [min, max] = [Math.min(...weights), Math.max(...weights)];
  const step = [2, 5, 10, 20].find((size) => max - min <= size * 5) ?? 50;
  const first = Math.floor(min / step);
  const last = Math.max(Math.ceil(max / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
};

const formatPace = (pace: number) => (pace === 0 ? '0' : `${pace > 0 ? '+' : '−'}${Math.abs(pace)}`);

export function BodyWeightCard() {
  const { userProfile, bodyWeightEntries, addBodyWeightEntry, deleteBodyWeightEntry } = useContext(AppContext);
  const { toast } = useToast();
  const [weightInput, setWeightInput] = useState('');
  const [isLoggingWeight, startWeightTransition] = useTransition();
  const [isGoalOpen, setIsGoalOpen] = useState(false);

  const unit = userProfile?.displayWeightUnit || 'kg';
  const goal = userProfile?.goalWeight;
  const chart = useMemo(() => getWeightChart(bodyWeightEntries, unit), [bodyWeightEntries, unit]);
  const trend = getWeightTrend(bodyWeightEntries, unit);

  const goalMin = goal ? fromKg(goal.min, unit) : null;
  const goalMax = goal ? fromKg(goal.max, unit) : null;
  const weights = [...chart.map((day) => day.weight), ...(goalMin && goalMax ? [goalMin, goalMax] : [])];
  const yTicks = getTicks(weights);

  const handleLog = () => {
    const value = parseFloat(weightInput);
    if (isNaN(value) || value <= 0) return;
    startWeightTransition(async () => {
      await addBodyWeightEntry(toKg(value, unit));
      setWeightInput('');
      toast({ title: 'Weight logged!' });
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle className="flex items-center">
            <Scale className="mr-2" />
            Body Weight
          </CardTitle>
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              aria-label={`Weight in ${unit}`}
              placeholder={unit}
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="w-20 h-8 text-sm px-2 rounded-md border border-input bg-background"
            />
            <Button size="sm" disabled={isLoggingWeight || !weightInput} onClick={handleLog}>
              <Plus className="mr-1 h-4 w-4" />
              Log
            </Button>
          </div>
        </div>
        <CardDescription>Daily weigh-ins jump around, so follow the average.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-muted/50 p-3">
            <Figure label="7-day avg" value={trend.average?.toString() ?? '—'} unit={unit} />
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <Figure label="Pace" value={trend.pace === null ? '—' : formatPace(trend.pace)} unit={`${unit}/week`} />
          </div>
          <button
            type="button"
            aria-label={goal ? 'Edit goal weight' : 'Set goal weight'}
            onClick={() => setIsGoalOpen(true)}
            className="rounded-lg bg-muted/50 p-3 text-left hover:bg-muted"
          >
            <Figure
              label={
                <>
                  Goal
                  <Pencil className="h-3 w-3 shrink-0" />
                </>
              }
              value={goal ? formatGoal(goal, unit) : 'Set'}
              unit={goal ? unit : undefined}
            />
          </button>
        </div>
        {goal && <p className="mt-3 text-sm">{describeGoalProgress(trend, goal, unit)}</p>}

        {chart.length > 1 ? (
          <>
            <ResponsiveContainer width="100%" height={200} className="mt-4">
              <ComposedChart data={chart} margin={{ top: 5, right: 12, bottom: 0, left: -20 }}>
                <XAxis
                  dataKey="time"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(time) => format(time, 'MMM d')}
                  minTickGap={24}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  stroke="#888888"
                />
                <YAxis fontSize={12} tickLine={false} axisLine={false} stroke="#888888" domain={[yTicks[0], yTicks[yTicks.length - 1]]} ticks={yTicks} />
                <Tooltip
                  labelFormatter={(time) => format(time, 'MMM d')}
                  formatter={(value, name) => [`${value} ${unit}`, name]}
                  contentStyle={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: 8 }}
                  itemStyle={{ color: 'hsl(var(--card-foreground))' }}
                />
                {goalMin !== null && goalMax !== null && (
                  goalMin === goalMax ? (
                    <ReferenceLine y={goalMin} stroke="hsl(var(--accent))" strokeWidth={2} strokeDasharray="4 4" />
                  ) : (
                    <ReferenceArea y1={goalMin} y2={goalMax} fill="hsl(var(--accent))" fillOpacity={0.25} />
                  )
                )}
                <Line
                  dataKey="weight"
                  name="Weigh-in"
                  stroke="none"
                  dot={{ r: 3, fill: '#888888', fillOpacity: 0.55, stroke: 'none' }}
                  activeDot={{ r: 5, fill: '#888888' }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="average"
                  name="7-day average"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
            <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#888888]/60" />
                Weigh-in
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-primary" />
                7-day average
              </span>
              {goal && (
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-4 rounded-sm bg-accent/25" />
                  Goal
                </span>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-4">
            {chart.length === 1 ? 'Log on at least 2 days to see your trend.' : 'No entries yet. Log your first weight above.'}
          </p>
        )}
        {bodyWeightEntries.length > 0 && (
          <div className="mt-4 space-y-1 max-h-40 overflow-y-auto">
            {[...bodyWeightEntries].reverse().map((e) => (
              <div key={e.id} className="flex justify-between items-center text-sm px-2 py-1 rounded hover:bg-muted/50 group">
                <span className="text-muted-foreground">{new Date(e.date).toLocaleDateString()}</span>
                <div className="flex items-center gap-3">
                  <span className="font-medium">{fromKg(e.weight, unit).toFixed(1)} {unit}</span>
                  <ConfirmDeleteButton item="this weight entry" onConfirm={() => deleteBodyWeightEntry(e.id)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
      <GoalWeightDialog open={isGoalOpen} onOpenChange={setIsGoalOpen} />
    </Card>
  );
}
